#include <Arduino.h>
#include <Wire.h>
#include <TFT_eSPI.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <Preferences.h>
#include <WiFi.h>
#include <WebServer.h>
#include <Update.h>
#include <stdlib.h>

#define PROJECT_NAME   "charlie_F4"
#define BUILT_BY_1     "Jaydeep Kumar, Jay Srivastav"
#define BUILT_BY_2     "Ankur Mishra, Abhiraj Kumar"
#define SPLASH_MS      2800

#define BATTERY_PIN  3
#define POT_PIN      11

#define CHARGER_SENSE_PIN  -1

#define LCD_D0    4
#define LCD_D1    5
#define LCD_D2   12
#define LCD_D3   13
#define LCD_D4   14
#define LCD_D5   15
#define LCD_D6   16
#define LCD_D7   17

#define LCD_CS    1
#define LCD_DC    2
#define LCD_WR   18
#define LCD_RD   21
#define LCD_RST  48

#define BUZZER_PIN  47
#define BUTTON_PIN  10

#define MPU_SDA      8
#define MPU_SCL      9

#define MPU_SMPLRT_DIV   0x19
#define MPU_CONFIG       0x1A
#define MPU_GYRO_CONFIG  0x1B
#define MPU_ACCEL_CONFIG 0x1C
#define MPU_ACCEL_XOUT   0x3B
#define MPU_PWR_MGMT_1   0x6B
#define MPU_WHO_AM_I     0x75

#define SERVICE_UUID    "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define NAV_CHAR_UUID   "beb5483e-36e1-4688-b7f5-ea07361b26a8"
#define TELEM_CHAR_UUID "1c95d5e3-d8f7-413a-bf3d-7a2e5d7be87e"

const float BATT_DIVIDER_RATIO = 4.33f;
const float BATT_DISCONNECTED_V = 0.2f;
const float BATT_MIN_V = 0.0f;
const float BATT_MAX_V = 12.0f;

const float CHG_RISE_V = 0.15f;
const float CHG_FALL_MARGIN_V = 0.05f;
const unsigned long CHG_ANIM_MS = 250;

const float CRASH_LEAN_DEG = 45.0f;
const float CRASH_HOLD_LEAN_DEG = 40.0f;
const float CRASH_G_THRESHOLD = 2.8f;
const int   CRASH_CONFIRM_SAMPLES = 5;
const unsigned long CRASH_VERIFY_MS = 5000;
const unsigned long CRASH_COUNTDOWN_MS = 15000;
const unsigned long OVERSPEED_CHIRP_MS = 2000;
const unsigned long ALERT_BANNER_MS = 4000;

const float FWD_REF[3] = {1.0f, 0.0f, 0.0f};

const float G = 9.80665f;
const float MAHONY_KP = 1.0f;
const float MAHONY_KI = 0.002f;
const float PHONE_SPEED_GAIN = 0.6f;
const unsigned long PHONE_SPEED_TIMEOUT_MS = 5000;
const unsigned long LONG_PRESS_MS = 700;

const int BIKE_DIAL_CX = 240;
const int BIKE_DIAL_CY = 144;
const int BIKE_DIAL_R = 96;
const int MAP_BOX_X = 10;
const int MAP_BOX_Y = 34;
const int MAP_BOX_W = 460;
const int MAP_BOX_H = 224;
const int ROUTE_CANVAS_X = 18;
const int ROUTE_CANVAS_Y = 44;
const int ROUTE_CANVAS_W = 226;
const int ROUTE_CANVAS_H = 204;
const int MAX_ROUTE_PTS = 24;

struct Theme {
  const char *name;
  uint16_t primary;
  uint16_t dim;
  uint16_t ring;
  uint16_t panel;
  uint16_t track;
  uint16_t grid;
  uint16_t secondary;
  uint16_t needle;
  uint16_t needleDim;
  uint16_t accent;
};

#define RGB565(r, g, b) ((((r) & 0xF8) << 8) | (((g) & 0xFC) << 3) | ((b) >> 3))

const Theme THEMES[] = {
  { "CITY",  RGB565(0,255,255),   RGB565(0,130,130),   RGB565(0,240,255),   RGB565(8,16,16),    RGB565(8,16,24),    RGB565(16,20,20),   RGB565(0,255,0),     RGB565(255,0,0),      RGB565(96,0,0),       RGB565(255,255,0)  },
  { "SPORT", RGB565(255,60,40),   RGB565(130,25,15),   RGB565(255,120,60),  RGB565(24,8,8),     RGB565(32,8,8),     RGB565(28,12,12),   RGB565(255,170,0),   RGB565(255,255,255),  RGB565(110,110,110),  RGB565(255,200,0)  },
  { "ECO",   RGB565(80,255,120),  RGB565(30,120,50),   RGB565(140,255,170), RGB565(8,22,12),    RGB565(8,24,12),    RGB565(14,24,16),   RGB565(180,255,60),  RGB565(255,220,0),    RGB565(110,90,0),     RGB565(180,255,60) },
  { "NIGHT", RGB565(255,170,40),  RGB565(110,70,10),   RGB565(200,130,30),  RGB565(20,12,4),    RGB565(24,14,4),    RGB565(22,14,6),    RGB565(200,120,30),  RGB565(255,90,20),    RGB565(100,35,8),     RGB565(255,190,80) },
};
const int THEME_COUNT = sizeof(THEMES) / sizeof(THEMES[0]);

uint8_t themeIdx = 0;
const Theme *T = &THEMES[0];
Preferences prefs;
volatile int pendingTheme = -1;
volatile int pendingBuzzer = -1;
volatile int pendingMode = -1;
bool buzzerMuted = false;

portMUX_TYPE bleMux = portMUX_INITIALIZER_UNLOCKED;
String pendingNavPayload = "";
volatile bool hasPendingNavPayload = false;

TFT_eSPI tft = TFT_eSPI();
BLECharacteristic *pTelemChar = nullptr;

enum CrashState : uint8_t {
  CRASH_NONE = 0,
  CRASH_VERIFY = 1,
  CRASH_COUNTDOWN = 2,
  CRASH_SOS = 3
};

portMUX_TYPE crashMux = portMUX_INITIALIZER_UNLOCKED;
uint8_t mpuAddr = 0;
bool bleConnected = false;
bool mpuReady = false;
volatile uint8_t crashState = CRASH_NONE;
volatile bool crashAlert = false;
volatile int crashCountdownSec = 0;
volatile int crashVerifySec = 0;
volatile bool pendingVerifyBeep = false;
volatile bool pendingCrashAck = false;
volatile bool pendingCrashTest = false;
unsigned long crashVerifyStartMs = 0;
unsigned long crashVerifyStillStartMs = 0;
unsigned long crashUprightStartMs = 0;
unsigned long crashCountdownStartMs = 0;
unsigned long lastCrashBeepMs = 0;
int prevRenderedCrashSec = -1;
uint8_t prevRenderedCrashState = 255;
uint8_t prevCrashStateLoop = CRASH_NONE;

int speedLimitKmh = 80;
volatile int pendingSpeedLimit = -1;
bool prevOverspeed = false;
unsigned long lastOverspeedBeepMs = 0;

bool lowFuelAlerted = false;
bool lowBattAlerted = false;
String activeAlertBanner = "";
unsigned long alertBannerUntilMs = 0;
bool prevAlertBannerVisible = false;

double odoKm = 0.0;
double lastSavedOdoKm = 0.0;
double nextServiceOdoKm = 1000.0;
float tripAKm = 0.0f;
float tripBKm = 0.0f;
unsigned long rideMovingMs = 0;
int maxTripSpeed = 0;
unsigned long lastTripTickMs = 0;
unsigned long stopIdleStartMs = 0;

float smoothFuelPct = 0.0f;
bool fuelSmoothInit = false;
float estFullRangeKm = 250.0f;
int dteKm = 0;

float maxLeanLeftDeg = 0.0f;
float maxLeanRightDeg = 0.0f;
int slopePct = 0;

int ridingScore = 100;
unsigned long lastAccelEventMs = 0;
unsigned long lastBrakeEventMs = 0;
unsigned long lastCornerEventMs = 0;
unsigned long lastSmoothBonusMs = 0;

float minStartupVolts = 99.0f;
bool battWeak = false;
bool battHealthInit = false;

volatile bool pendingTripResetA = false;
volatile bool pendingTripResetB = false;
volatile bool pendingLeanReset = false;
volatile bool pendingSvcReset = false;
volatile int pendingTankRangeKm = -1;
unsigned long lastInsightsUiMs = 0;

bool useMph = false;
volatile int pendingUnitMph = -1;
bool autoNightTheme = true;
uint8_t dayThemeIdx = 0;
volatile int pendingAutoNight = -1;
volatile int pendingClockHour = -1;

int navDistMeters = -1;
int navStepMaxMeters = 300;
bool turnNowAlerted = false;

String popupTitle = "";
String popupBody = "";
unsigned long popupUntilMs = 0;
bool prevPopupVisible = false;
bool popupDrawn = false;

WebServer otaServer(80);
bool otaModeActive = false;
volatile bool pendingOtaStart = false;
String pendingOtaSsid = "";
String pendingOtaPass = "";
String otaNetStr = "";
String otaUrlStr = "";
int otaLastPct = -1;

volatile bool staticUiDrawn = false;
bool navDirty = true;
bool prevBlinkState = false;
uint8_t uiMode = 0;

String navDir = "READY";
String navDist = "--";
String navStreet = "Connect Phone";

int routeX[MAX_ROUTE_PTS];
int routeY[MAX_ROUTE_PTS];
int routeCount = 0;

volatile int currentSpeed = 0;
float displaySpeed = 0.0f;
int prevSpeed = -1;
int lastRenderedSpeedSource = -1;

volatile bool bleSpeedActive = false;
volatile bool newPhoneSpeed = false;
volatile float phoneSpeedMps = 0.0f;
volatile unsigned long phoneSpeedMs = 0;
volatile bool phoneGpsSpeedMode = false;
volatile bool resetSpeedRequested = false;
portMUX_TYPE speedMux = portMUX_INITIALIZER_UNLOCKED;

float q0 = 1, q1 = 0, q2 = 0, q3 = 0;
float gyroBias[3] = {0, 0, 0};
float accelBias[3] = {0, 0, 0};
float fwdVec[3] = {1, 0, 0};
float eInt[3] = {0, 0, 0};
float vFwd = 0.0f;
float prevAccelFwd = 0.0f;
float prevLeanDeg = 0.0f;
float prevPitchDeg = 0.0f;
float filteredRollDeg = 0.0f;
float filteredPitchDeg = 0.0f;
int stationaryCount = 0;
int crashCount = 0;
int imuFailCount = 0;

#define DEBUG_IMU 1
const int   STILL_WIN = 40;
const int   STILL_HOLD_SAMPLES = 20;
const float STILL_ACC_STD_G = 0.025f;
const float STILL_GYRO_RAD  = 0.07f;
const float STILL_DEV_G     = 0.05f;
float winA[STILL_WIN][3];
float winW[STILL_WIN];
int winIdx = 0, winFill = 0;
float stillStd = 0, stillGyro = 0, stillDev = 0;
volatile float leanAngle = 0.0f;
volatile float pitchAngle = 0.0f;
volatile float gForce = 1.0f;
int prevLeanInt = 999;

float batteryVolts = 0.0f;
bool batteryConnected = false;
int batteryPct = 0;
float smoothBatteryPct = 0.0f;
float animBattPct = 0.0f;
int prevBatteryPct = -1;
float prevBatteryVolts = -1.0f;
int fuelPct = 0;
float animFuelPct = 0.0f;
int prevFuelPct = -1;

bool charging = false;
bool prevCharging = false;
bool chargingByVolt = false;
bool chargerInit = false;
float vFast = 0.0f, vSlow = 0.0f, vBase = 0.0f;
int chgFrame = 0;
unsigned long lastChgAnimMs = 0;
volatile bool pendingSplash = false;

unsigned long lastSensorMs = 0;
unsigned long lastUiMs = 0;
unsigned long lastBleMs = 0;
volatile unsigned long buzzerOffMs = 0;

void applyTheme(uint8_t idx, bool save = true) {
  themeIdx = idx % THEME_COUNT;
  T = &THEMES[themeIdx];
  staticUiDrawn = false;
  if (save) {
    prefs.begin("cluster", false);
    prefs.putUChar("theme", themeIdx);
    prefs.end();
  }
}

void showThemeToast() {
  tft.fillRoundRect(170, 120, 140, 40, 8, T->panel);
  tft.drawRoundRect(170, 120, 140, 40, 8, T->primary);
  tft.setTextDatum(MC_DATUM);
  tft.setTextColor(T->primary, T->panel);
  tft.drawString(T->name, 240, 140, 4);
  delay(450);
}

void triggerBeep(unsigned long durationMs) {
  if (buzzerMuted) {
    digitalWrite(BUZZER_PIN, LOW);
    buzzerOffMs = 0;
    return;
  }
  digitalWrite(BUZZER_PIN, HIGH);
  buzzerOffMs = millis() + durationMs;
}

void showAlertBanner(const String &msg) {
  activeAlertBanner = msg;
  alertBannerUntilMs = millis() + ALERT_BANNER_MS;
  navDirty = true;
}

void resetCrashState() {
  portENTER_CRITICAL(&crashMux);
  crashState = CRASH_NONE;
  crashAlert = false;
  crashCountdownSec = 0;
  crashVerifySec = 0;
  crashCount = 0;
  crashVerifyStartMs = 0;
  crashVerifyStillStartMs = 0;
  crashUprightStartMs = 0;
  crashCountdownStartMs = 0;
  portEXIT_CRITICAL(&crashMux);
  prevRenderedCrashSec = -1;
  prevRenderedCrashState = 255;
  navDirty = true;
  staticUiDrawn = false;
}

void startCrashCountdown() {
  unsigned long nowMs = millis();
  portENTER_CRITICAL(&crashMux);
  crashState = CRASH_COUNTDOWN;
  crashAlert = true;
  crashCountdownStartMs = nowMs;
  crashCountdownSec = 15;
  crashVerifyStartMs = 0;
  crashVerifyStillStartMs = 0;
  crashUprightStartMs = 0;
  portEXIT_CRITICAL(&crashMux);
  lastCrashBeepMs = 0;
  prevRenderedCrashSec = -1;
  prevRenderedCrashState = 255;
  staticUiDrawn = false;
}

void saveOdoAndTrips() {
  prefs.begin("cluster", false);
  prefs.putDouble("odoKm", odoKm);
  prefs.putFloat("tripAKm", tripAKm);
  prefs.putFloat("tripBKm", tripBKm);
  prefs.putDouble("svcOdo", nextServiceOdoKm);
  prefs.end();
  lastSavedOdoKm = odoKm;
}

int getAvgTripSpeed() {
  if (rideMovingMs < 2000) return 0;
  double hours = (double)rideMovingMs / 3600000.0;
  return constrain((int)round((double)tripAKm / hours), 0, 140);
}

int getServiceDueKm() {
  return (int)round(nextServiceOdoKm - odoKm);
}

int toDisplaySpd(int kmh) {
  return useMph ? (int)roundf(kmh * 0.621371f) : kmh;
}

double toDisplayDist(double km) {
  return useMph ? (km * 0.621371) : km;
}

const char* speedUnitStr() {
  return useMph ? "mph" : "km/h";
}

const char* distUnitStr() {
  return useMph ? "mi" : "km";
}

int parseNavDistMeters(const String &d) {
  String s = d;
  s.trim();
  s.toLowerCase();
  if (s.length() == 0 || s == "--") return -1;
  float val = s.toFloat();
  if (!isfinite(val) || val <= 0.0f) return -1;
  if (s.indexOf("km") >= 0) return (int)roundf(val * 1000.0f);
  if (s.indexOf("mi") >= 0) return (int)roundf(val * 1609.34f);
  return (int)roundf(val);
}

bool isTurnNowActive() {
  return (navDistMeters > 0 && navDistMeters <= 60 &&
          (navDir == "LEFT" || navDir == "RIGHT" || navDir == "STRAIGHT"));
}

void showCommsPopup(const String &title, const String &body) {
  popupTitle = title;
  popupBody = body;
  popupUntilMs = millis() + 6000;
  popupDrawn = false;
}

void drawOtaScreen(const String &statusLine, int pct = -1) {
  if (pct < 0) {
    tft.fillScreen(TFT_BLACK);
    tft.drawRoundRect(10, 10, 460, 300, 12, T->primary);
    tft.setTextDatum(MC_DATUM);
    tft.setTextColor(T->primary, TFT_BLACK);
    tft.drawString("CHARLIE F4 - WIFI OTA", 240, 46, 4);
    tft.setTextColor(TFT_WHITE, TFT_BLACK);
    tft.drawString(otaNetStr, 240, 96, 2);
    tft.setTextColor(T->accent, TFT_BLACK);
    tft.drawString("Open: " + otaUrlStr, 240, 130, 4);
    tft.setTextColor(TFT_LIGHTGREY, TFT_BLACK);
    tft.drawString(statusLine, 240, 180, 2);
    tft.setTextColor(T->dim, TFT_BLACK);
    tft.drawString("Press Button to Exit & Reboot", 240, 280, 2);
    otaLastPct = -1;
    return;
  }

  if (pct != otaLastPct) {
    otaLastPct = pct;
    tft.fillRect(60, 165, 360, 68, TFT_BLACK);
    tft.setTextDatum(MC_DATUM);
    tft.setTextColor(TFT_WHITE, TFT_BLACK);
    tft.drawString(statusLine + " (" + String(pct) + "%)", 240, 180, 2);
    tft.drawRoundRect(78, 202, 324, 18, 5, T->dim);
    int w = (320 * constrain(pct, 0, 100)) / 100;
    if (w > 0) tft.fillRect(80, 204, w, 14, T->primary);
  }
}

void enterOtaMode() {
  saveOdoAndTrips();
  digitalWrite(BUZZER_PIN, LOW);
  buzzerOffMs = 0;

  String ssidCopy;
  String passCopy;
  portENTER_CRITICAL(&bleMux);
  ssidCopy = pendingOtaSsid;
  passCopy = pendingOtaPass;
  portEXIT_CRITICAL(&bleMux);

  bleConnected = false;
  BLEDevice::deinit(false);
  delay(150);

  bool staConnected = false;
  if (ssidCopy.length() > 0) {
    otaNetStr = "Connecting WiFi: " + ssidCopy;
    otaUrlStr = "...";
    drawOtaScreen("Connecting to WiFi (15s timeout)...");
    WiFi.mode(WIFI_STA);
    WiFi.begin(ssidCopy.c_str(), passCopy.c_str());
    unsigned long startMs = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - startMs < 15000) {
      delay(250);
    }
    if (WiFi.status() == WL_CONNECTED) {
      staConnected = true;
      otaNetStr = "WiFi: " + ssidCopy;
      otaUrlStr = "http://" + WiFi.localIP().toString();
    }
  }

  if (!staConnected) {
    WiFi.disconnect(true);
    WiFi.mode(WIFI_AP);
    WiFi.softAP("CharlieF4-OTA", "charlief4");
    otaNetStr = "AP: CharlieF4-OTA  Pass: charlief4";
    otaUrlStr = "http://" + WiFi.softAPIP().toString();
  }

  otaServer.on("/", HTTP_GET, []() {
    String html =
      "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
      "<title>Charlie F4 OTA</title><style>body{background:#0e0e0e;color:#fff;font-family:sans-serif;padding:24px;text-align:center}"
      ".card{background:#1b1b1b;border:1px solid #2a2a2a;border-radius:16px;padding:20px;max-width:400px;margin:auto}"
      "h2{color:#c8f526;margin-top:0}input[type=file]{margin:16px 0;color:#ccc}"
      "button{background:#c8f526;color:#0e0e0e;border:none;border-radius:999px;padding:12px 24px;font-weight:800;font-size:15px}"
      "#p{margin-top:14px;color:#c8f526;font-weight:700}</style></head><body><div class='card'>"
      "<h2>Charlie F4 Firmware OTA</h2><p>Select compiled .bin file to flash ESP32-S3.</p>"
      "<form id='f' method='POST' action='/update' enctype='multipart/form-data'>"
      "<input type='file' name='update' accept='.bin' required><br>"
      "<button type='submit'>Upload &amp; Flash</button></form><div id='p'></div></div>"
      "<script>document.getElementById('f').onsubmit=function(e){e.preventDefault();var xhr=new XMLHttpRequest();"
      "xhr.upload.onprogress=function(ev){if(ev.lengthComputable){document.getElementById('p').innerText='Uploading: '+Math.round(ev.loaded*100/ev.total)+'%';}};"
      "xhr.onload=function(){document.getElementById('p').innerText=xhr.responseText;};"
      "xhr.open('POST','/update',true);xhr.send(new FormData(this));};</script></body></html>";
    otaServer.send(200, "text/html", html);
  });

  otaServer.on(
    "/update",
    HTTP_POST,
    []() {
      bool ok = !Update.hasError();
      otaServer.send(200, "text/plain", ok ? "Update OK! Rebooting cluster..." : "Update FAILED!");
      drawOtaScreen(ok ? "OTA Complete! Rebooting..." : "OTA Failed!", ok ? 100 : 0);
      delay(1200);
      if (ok) ESP.restart();
    },
    []() {
      HTTPUpload &upload = otaServer.upload();
      if (upload.status == UPLOAD_FILE_START) {
        otaLastPct = -1;
        drawOtaScreen("Flashing firmware...", 0);
        if (!Update.begin(UPDATE_SIZE_UNKNOWN)) {
          Update.printError(Serial);
        }
      } else if (upload.status == UPLOAD_FILE_WRITE) {
        if (Update.write(upload.buf, upload.currentSize) != upload.currentSize) {
          Update.printError(Serial);
        }
        if (upload.totalSize > 0) {
          int pct = (int)((upload.totalSize * 100UL) / max((size_t)1, (size_t)Update.size()));
          if (Update.size() == 0 || Update.size() == UPDATE_SIZE_UNKNOWN) pct = 50;
          drawOtaScreen("Flashing firmware...", constrain(pct, 1, 99));
        }
      } else if (upload.status == UPLOAD_FILE_END) {
        if (Update.end(true)) {
          drawOtaScreen("Verified! Finalizing...", 100);
        } else {
          Update.printError(Serial);
        }
      }
    }
  );

  otaServer.begin();
  otaModeActive = true;
  drawOtaScreen("Ready for .bin firmware upload");
  triggerBeep(120);
}

String getBatteryLevelText(bool connected, int pct) {
  if (!connected) return "NO BATT";
  if (pct <= 15) return "LOW";
  if (pct <= 50) return "MED";
  if (pct <= 85) return "HIGH";
  return "FULL";
}

String getFuelLevelText(int pct) {
  if (pct <= 15) return "LOW";
  if (pct <= 50) return "MED";
  if (pct <= 85) return "HIGH";
  return "FULL";
}

void drawLightningBolt(int cx, int cy, int s, uint16_t col) {
  tft.fillTriangle(cx + s / 3, cy - s, cx - s / 2, cy + s / 6, cx + s / 12, cy + s / 6, col);
  tft.fillTriangle(cx - s / 3, cy + s, cx + s / 2, cy - s / 6, cx - s / 12, cy - s / 6, col);
}

void showSplash(unsigned long durationMs) {
  tft.fillScreen(TFT_BLACK);

  tft.drawRoundRect(8, 8, 464, 304, 14, T->dim);
  tft.drawRoundRect(12, 12, 456, 296, 12, T->primary);

  tft.setTextDatum(MC_DATUM);
  tft.setTextSize(2);
  tft.setTextColor(T->primary, TFT_BLACK);
  tft.drawString(PROJECT_NAME, 240, 100, 4);
  tft.setTextSize(1);

  tft.drawFastHLine(90, 145, 300, T->dim);

  tft.setTextColor(T->accent, TFT_BLACK);
  tft.drawString("Built by", 240, 175, 2);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.drawString(BUILT_BY_1, 240, 205, 2);
  tft.drawString(BUILT_BY_2, 240, 228, 2);

  const int bx = 100, by = 268, bw = 280, bh = 12;
  tft.drawRoundRect(bx - 2, by - 2, bw + 4, bh + 4, 4, T->dim);
  unsigned long start = millis();
  while (true) {
    unsigned long el = millis() - start;
    if (el >= durationMs) break;
    int w = (int)((bw * el) / durationMs);
    tft.fillRect(bx, by, w, bh, T->primary);
    delay(20);
  }
  tft.fillRect(bx, by, bw, bh, T->primary);
  delay(150);
}

void mpuWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(mpuAddr);
  Wire.write(reg);
  Wire.write(val);
  Wire.endTransmission();
}

bool probeAndWakeMpu(uint8_t addr) {
  Wire.beginTransmission(addr);
  if (Wire.endTransmission() != 0) return false;
  Wire.beginTransmission(addr);
  Wire.write(MPU_WHO_AM_I);
  if (Wire.endTransmission(false) != 0) return false;
  Wire.requestFrom(addr, (uint8_t)1);
  if (!Wire.available()) return false;
  Wire.read();
  Wire.beginTransmission(addr);
  Wire.write(MPU_PWR_MGMT_1);
  Wire.write(0x01);
  if (Wire.endTransmission() != 0) return false;
  return true;
}

void mpuConfigure() {
  mpuWrite(MPU_SMPLRT_DIV, 0);
  mpuWrite(MPU_CONFIG, 0x03);
  mpuWrite(MPU_GYRO_CONFIG, 0x08);
  mpuWrite(MPU_ACCEL_CONFIG, 0x08);
}

bool readIMU(float a[3], float w[3]) {
  if (mpuAddr == 0) return false;
  Wire.beginTransmission(mpuAddr);
  Wire.write(MPU_ACCEL_XOUT);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(mpuAddr, (uint8_t)14) != 14) return false;
  int16_t r[7];
  for (int i = 0; i < 7; i++) {
    int hi = Wire.read();
    int lo = Wire.read();
    r[i] = (int16_t)((hi << 8) | lo);
  }
  a[0] = r[0] / 8192.0f;
  a[1] = r[1] / 8192.0f;
  a[2] = r[2] / 8192.0f;
  const float d2r = 0.0174532925f / 65.5f;
  w[0] = r[4] * d2r - gyroBias[0];
  w[1] = r[5] * d2r - gyroBias[1];
  w[2] = r[6] * d2r - gyroBias[2];
  return true;
}

void calibrateIMU() {
  float sa[3] = {0, 0, 0}, sw[3] = {0, 0, 0};
  int n = 0;
  gyroBias[0] = gyroBias[1] = gyroBias[2] = 0;
  for (int i = 0; i < 400; i++) {
    float a[3], w[3];
    if (readIMU(a, w)) {
      for (int k = 0; k < 3; k++) { sa[k] += a[k]; sw[k] += w[k]; }
      n++;
    }
    delay(3);
  }
  if (n < 100) { mpuReady = false; return; }
  for (int k = 0; k < 3; k++) { gyroBias[k] = sw[k] / n; sa[k] /= n; }

  float norm = sqrtf(sa[0]*sa[0] + sa[1]*sa[1] + sa[2]*sa[2]);
  float down[3] = { sa[0]/norm, sa[1]/norm, sa[2]/norm };
  for (int k = 0; k < 3; k++) accelBias[k] = sa[k] - down[k];

  float dot = FWD_REF[0]*down[0] + FWD_REF[1]*down[1] + FWD_REF[2]*down[2];
  float f[3] = { FWD_REF[0]-dot*down[0], FWD_REF[1]-dot*down[1], FWD_REF[2]-dot*down[2] };
  float fn = sqrtf(f[0]*f[0] + f[1]*f[1] + f[2]*f[2]);
  if (fn < 0.01f) { f[0] = 1; f[1] = 0; f[2] = 0; fn = 1; }
  for (int k = 0; k < 3; k++) fwdVec[k] = f[k] / fn;

  float roll  = atan2f(down[1], down[2]);
  float pitch = atan2f(-down[0], sqrtf(down[1]*down[1] + down[2]*down[2]));
  float cr = cosf(roll/2), sr = sinf(roll/2), cp = cosf(pitch/2), sp = sinf(pitch/2);
  q0 = cr*cp; q1 = sr*cp; q2 = cr*sp; q3 = -sr*sp;

  eInt[0] = eInt[1] = eInt[2] = 0;
  filteredRollDeg = roll * 180.0f / PI;
  filteredPitchDeg = pitch * 180.0f / PI;
  leanAngle = filteredRollDeg;
  pitchAngle = filteredPitchDeg;
  prevLeanDeg = leanAngle;
  prevPitchDeg = pitchAngle;
  vFwd = 0; prevAccelFwd = 0; stationaryCount = 0; crashCount = 0;
  winFill = 0; winIdx = 0;
}

void mahonyUpdate(const float a[3], const float w[3], float dt) {
  float an = sqrtf(a[0]*a[0] + a[1]*a[1] + a[2]*a[2]);
  float vx = 2*(q1*q3 - q0*q2);
  float vy = 2*(q0*q1 + q2*q3);
  float vz = q0*q0 - q1*q1 - q2*q2 + q3*q3;
  float linG = sqrtf((a[0]-vx)*(a[0]-vx) + (a[1]-vy)*(a[1]-vy) + (a[2]-vz)*(a[2]-vz));
  float trust = constrain(1.0f - fabsf(an - 1.0f) * 4.0f, 0.0f, 1.0f)
              * constrain(1.0f - linG * 8.0f, 0.0f, 1.0f);

  float gx = w[0], gy = w[1], gz = w[2];
  if (trust > 0.0f && an > 0.01f) {
    float ax = a[0]/an, ay = a[1]/an, az = a[2]/an;
    float ex = (ay*vz - az*vy) * trust;
    float ey = (az*vx - ax*vz) * trust;
    float ez = (ax*vy - ay*vx) * trust;
    eInt[0] += ex * MAHONY_KI * dt;
    eInt[1] += ey * MAHONY_KI * dt;
    eInt[2] += ez * MAHONY_KI * dt;
    gx += MAHONY_KP*ex + eInt[0];
    gy += MAHONY_KP*ey + eInt[1];
    gz += MAHONY_KP*ez + eInt[2];
  }
  gx *= 0.5f*dt; gy *= 0.5f*dt; gz *= 0.5f*dt;
  float qa = q0, qb = q1, qc = q2;
  q0 += (-qb*gx - qc*gy - q3*gz);
  q1 += ( qa*gx + qc*gz - q3*gy);
  q2 += ( qa*gy - qb*gz + q3*gx);
  q3 += ( qa*gz + qb*gy - qc*gx);
  float n = 1.0f / sqrtf(q0*q0 + q1*q1 + q2*q2 + q3*q3);
  q0 *= n; q1 *= n; q2 *= n; q3 *= n;
}

void pushStillWindow(const float a[3], float wMag) {
  winA[winIdx][0] = a[0]; winA[winIdx][1] = a[1]; winA[winIdx][2] = a[2];
  winW[winIdx] = wMag;
  winIdx = (winIdx + 1) % STILL_WIN;
  if (winFill < STILL_WIN) winFill++;
}

bool isStationary(const float gv[3]) {
  if (winFill < STILL_WIN) return false;
  float m[3] = {0, 0, 0}, mw = 0;
  for (int i = 0; i < STILL_WIN; i++) {
    m[0] += winA[i][0]; m[1] += winA[i][1]; m[2] += winA[i][2]; mw += winW[i];
  }
  for (int k = 0; k < 3; k++) m[k] /= STILL_WIN;
  mw /= STILL_WIN;
  float var = 0;
  for (int i = 0; i < STILL_WIN; i++) {
    for (int k = 0; k < 3; k++) { float d = winA[i][k] - m[k]; var += d * d; }
  }
  stillStd  = sqrtf(var / STILL_WIN);
  stillGyro = mw;
  stillDev  = sqrtf((m[0]-gv[0])*(m[0]-gv[0]) + (m[1]-gv[1])*(m[1]-gv[1]) + (m[2]-gv[2])*(m[2]-gv[2]));
  return (stillStd < STILL_ACC_STD_G) && (stillGyro < STILL_GYRO_RAD) && (stillDev < STILL_DEV_G);
}

bool getPhoneGpsState(float &speedMps, bool &fresh, bool &isNew, bool consumeNew) {
  bool selected;
  portENTER_CRITICAL(&speedMux);
  selected = phoneGpsSpeedMode;
  speedMps = phoneSpeedMps;
  fresh = bleSpeedActive && (millis() - phoneSpeedMs < PHONE_SPEED_TIMEOUT_MS);
  if (!fresh) bleSpeedActive = false;
  isNew = newPhoneSpeed;
  if (consumeNew) newPhoneSpeed = false;
  portEXIT_CRITICAL(&speedMux);
  return selected;
}

bool getPhoneGpsStatus(bool &fresh) {
  bool selected;
  portENTER_CRITICAL(&speedMux);
  selected = phoneGpsSpeedMode;
  fresh = bleSpeedActive && (millis() - phoneSpeedMs < PHONE_SPEED_TIMEOUT_MS);
  if (!fresh) bleSpeedActive = false;
  portEXIT_CRITICAL(&speedMux);
  return selected;
}

void updateSpeed(float dt) {
  float gpsSpeedMps = 0.0f;
  bool gpsFresh = false;
  bool newGpsSpeed = false;
  bool usePhoneGps = getPhoneGpsState(gpsSpeedMps, gpsFresh, newGpsSpeed, true);

  if (resetSpeedRequested) {
    portENTER_CRITICAL(&speedMux);
    resetSpeedRequested = false;
    portEXIT_CRITICAL(&speedMux);
    vFwd = 0.0f;
    prevAccelFwd = 0.0f;
    stationaryCount = 0;
    winFill = 0;
    winIdx = 0;
  }

  float a[3], w[3];
  if (!readIMU(a, w)) {
    if (++imuFailCount > 50) mpuReady = false;
    if (!usePhoneGps) return;
  } else {
    imuFailCount = 0;

    mahonyUpdate(a, w, dt);

    float gv[3] = {
      2*(q1*q3 - q0*q2),
      2*(q0*q1 + q2*q3),
      q0*q0 - q1*q1 - q2*q2 + q3*q3
    };

    leanAngle = -atan2f(gv[0], gv[2]) * 180.0f / PI;
    pitchAngle = -atan2f(gv[1], gv[2]) * 180.0f / PI;

    float aMag = sqrtf(a[0]*a[0] + a[1]*a[1] + a[2]*a[2]);
    gForce = aMag;

    float wMag = sqrtf(w[0]*w[0] + w[1]*w[1] + w[2]*w[2]);
    pushStillWindow(a, wMag);
    bool stillNow = isStationary(gv);

    float clampedPitch = constrain(pitchAngle, -45.0f, 45.0f);
    slopePct = constrain((int)roundf(tanf(clampedPitch * PI / 180.0f) * 100.0f), -99, 99);

    float lin[3];
    for (int k = 0; k < 3; k++) lin[k] = (a[k] - gv[k] - accelBias[k]) * G;
    float aFwd = lin[0]*fwdVec[0] + lin[1]*fwdVec[1] + lin[2]*fwdVec[2];

    unsigned long nowMs = millis();
    float tiltDeg = max(fabsf(leanAngle), fabsf(pitchAngle));
    portENTER_CRITICAL(&crashMux);
    uint8_t curCrashState = crashState;
    if (curCrashState == CRASH_NONE) {
      if (tiltDeg >= CRASH_LEAN_DEG || aMag > CRASH_G_THRESHOLD) crashCount++;
      else crashCount = 0;
      if (crashCount >= CRASH_CONFIRM_SAMPLES) {
        crashState = CRASH_VERIFY;
        crashVerifyStartMs = nowMs;
        crashVerifyStillStartMs = nowMs;
        crashUprightStartMs = 0;
        crashVerifySec = 5;
        pendingVerifyBeep = true;
        navDirty = true;
      }
    } else if (curCrashState == CRASH_VERIFY) {
      bool tiltedAndSlow = (tiltDeg >= CRASH_HOLD_LEAN_DEG) && (currentSpeed < 5);
      if (tiltedAndSlow) {
        crashUprightStartMs = 0;
        if (stillNow || wMag < 0.8f) {
          if (crashVerifyStillStartMs == 0) crashVerifyStillStartMs = nowMs;
          unsigned long heldMs = nowMs - crashVerifyStillStartMs;
          int remSec = constrain((int)((CRASH_VERIFY_MS - min(heldMs, CRASH_VERIFY_MS) + 999) / 1000), 1, 5);
          if (remSec != crashVerifySec) {
            crashVerifySec = remSec;
            navDirty = true;
          }
          if (heldMs >= CRASH_VERIFY_MS) {
            crashState = CRASH_COUNTDOWN;
            crashAlert = true;
            crashVerifySec = 0;
            crashCountdownStartMs = nowMs;
            crashCountdownSec = 15;
            staticUiDrawn = false;
          }
        }
      } else {
        if (crashUprightStartMs == 0) crashUprightStartMs = nowMs;
        if (nowMs - crashUprightStartMs >= 400) {
          crashVerifyStillStartMs = 0;
        }
        if (nowMs - crashUprightStartMs >= 1000) {
          crashState = CRASH_NONE;
          crashVerifySec = 0;
          crashCount = 0;
          crashVerifyStartMs = 0;
          crashUprightStartMs = 0;
          navDirty = true;
        }
      }
      if (crashState == CRASH_VERIFY && (nowMs - crashVerifyStartMs >= 12000)) {
        crashState = CRASH_NONE;
        crashVerifySec = 0;
        crashCount = 0;
        crashVerifyStartMs = 0;
        crashUprightStartMs = 0;
        navDirty = true;
      }
    }
    portEXIT_CRITICAL(&crashMux);

    if (curCrashState == CRASH_NONE) {
      if (leanAngle < -2.0f && fabsf(leanAngle) <= 60.0f) {
        float mag = fabsf(leanAngle);
        if (mag > maxLeanLeftDeg) maxLeanLeftDeg = mag;
      } else if (leanAngle > 2.0f && leanAngle <= 60.0f) {
        if (leanAngle > maxLeanRightDeg) maxLeanRightDeg = leanAngle;
      }

      if (currentSpeed >= 5) {
        bool penalized = false;
        if (aFwd > 3.5f && (nowMs - lastAccelEventMs >= 2500)) {
          lastAccelEventMs = nowMs;
          ridingScore = max(0, ridingScore - 3);
          penalized = true;
        }
        if (aFwd < -4.0f && (nowMs - lastBrakeEventMs >= 2500)) {
          lastBrakeEventMs = nowMs;
          ridingScore = max(0, ridingScore - 4);
          penalized = true;
        }
        if (fabsf(leanAngle) > 35.0f && (nowMs - lastCornerEventMs >= 2500)) {
          lastCornerEventMs = nowMs;
          ridingScore = max(0, ridingScore - 2);
          penalized = true;
        }
        if (penalized) {
          lastSmoothBonusMs = nowMs;
        } else if (nowMs - lastSmoothBonusMs >= 60000) {
          lastSmoothBonusMs = nowMs;
          if (ridingScore < 100) ridingScore++;
        }
      } else {
        lastSmoothBonusMs = nowMs;
      }
    }

    if (!usePhoneGps) {
      stationaryCount = stillNow ? stationaryCount + 1 : 0;

      if (stationaryCount >= STILL_HOLD_SAMPLES) {
        vFwd = 0.0f;
        prevAccelFwd = 0.0f;
        for (int k = 0; k < 3; k++) {
          gyroBias[k] += 0.002f * w[k];
          accelBias[k] += 0.01f * ((a[k] - gv[k]) - accelBias[k]);
        }
      } else {
        if (fabsf(aFwd) < 0.25f) aFwd = 0.0f;
        vFwd += 0.5f * (prevAccelFwd + aFwd) * dt;
        prevAccelFwd = aFwd;
      }

#if DEBUG_IMU
      static int dbgCnt = 0;
      if (++dbgCnt >= 25) {
        dbgCnt = 0;
        Serial.printf("roll=%6.1f  pitch=%6.1f  g=%.2f  aFwd=%+.2f  st=%d  v=%5.1f km/h\n",
                      leanAngle, pitchAngle, aMag, aFwd, stationaryCount, vFwd * 3.6f);
      }
#endif
    }
  }

  if (usePhoneGps) {
    if (gpsFresh) {
      if (newGpsSpeed) {
        vFwd += PHONE_SPEED_GAIN * (gpsSpeedMps - vFwd);
      } else {
        vFwd += (1.0f - expf(-6.0f * dt)) * (gpsSpeedMps - vFwd);
      }
    } else {
      vFwd = 0.0f;
    }
    prevAccelFwd = 0.0f;
    stationaryCount = 0;
  }

  vFwd = constrain(vFwd, 0.0f, 38.88f);
  currentSpeed = constrain((int)roundf(vFwd * 3.6f), 0, 140);
}

void imuTask(void *param) {
  TickType_t last = xTaskGetTickCount();
  unsigned long prevUs = micros();
  for (;;) {
    vTaskDelayUntil(&last, pdMS_TO_TICKS(8));
    unsigned long nowUs = micros();
    float dt = (nowUs - prevUs) / 1e6f;
    prevUs = nowUs;
    if (dt <= 0.0f || dt > 0.1f) dt = 0.008f;
    updateSpeed(dt);
  }
}

void parseRoutePoints(const String &pointsStr) {
  routeCount = 0;
  int startIdx = 0;
  while (startIdx < (int)pointsStr.length() && routeCount < MAX_ROUTE_PTS) {
    int semiIdx = pointsStr.indexOf(';', startIdx);
    String pair = (semiIdx >= 0) ? pointsStr.substring(startIdx, semiIdx) : pointsStr.substring(startIdx);
    int commaIdx = pair.indexOf(',');
    if (commaIdx > 0) {
      int px = pair.substring(0, commaIdx).toInt();
      int py = pair.substring(commaIdx + 1).toInt();
      routeX[routeCount] = constrain(px, ROUTE_CANVAS_X + 6, ROUTE_CANVAS_X + ROUTE_CANVAS_W - 6);
      routeY[routeCount] = constrain(py, ROUTE_CANVAS_Y + 6, ROUTE_CANVAS_Y + ROUTE_CANVAS_H - 6);
      routeCount++;
    }
    if (semiIdx < 0) break;
    startIdx = semiIdx + 1;
  }
}

bool parseSpeedKmh(const String &value, float &speedKmh) {
  String input = value;
  input.trim();
  if (input.length() == 0) return false;

  const char *start = input.c_str();
  char *end = nullptr;
  float parsed = strtof(start, &end);
  while (*end == ' ' || *end == '\t') end++;
  if (end == start || *end != '\0' || !isfinite(parsed) || parsed < 0.0f || parsed > 140.0f) {
    return false;
  }
  speedKmh = parsed;
  return true;
}

void acceptPhoneGpsSpeed(float speedKmh) {
  portENTER_CRITICAL(&speedMux);
  phoneSpeedMps = speedKmh / 3.6f;
  phoneSpeedMs = millis();
  bleSpeedActive = true;
  newPhoneSpeed = true;
  portEXIT_CRITICAL(&speedMux);
}

void setPhoneGpsSpeedMode(bool enabled) {
  bool changed;
  portENTER_CRITICAL(&speedMux);
  changed = (phoneGpsSpeedMode != enabled);
  if (changed) {
    phoneGpsSpeedMode = enabled;
    bleSpeedActive = false;
    newPhoneSpeed = false;
    resetSpeedRequested = true;
  }
  portEXIT_CRITICAL(&speedMux);
  if (!changed) return;

  currentSpeed = 0;
  staticUiDrawn = false;
  prefs.begin("cluster", false);
  prefs.putBool("gpsSpeed", enabled);
  prefs.end();
}

void applyNavFields(const String &dirStr, const String &distStr, const String &streetStr, bool hasSpeed, const String &spdStr) {
  String prevDir = navDir;
  String prevStreet = navStreet;
  navDir = dirStr;
  navDir.trim();
  navDir.toUpperCase();
  navDist = distStr;
  navDist.trim();
  navStreet = streetStr;
  navStreet.trim();
  navDistMeters = parseNavDistMeters(navDist);
  if (navDir == "READY") {
    routeCount = 0;
    navStepMaxMeters = 300;
    turnNowAlerted = false;
  } else {
    if (navDir != prevDir || navStreet != prevStreet || navDistMeters > navStepMaxMeters) {
      navStepMaxMeters = max(navDistMeters, 200);
      turnNowAlerted = false;
    }
    if (isTurnNowActive() && !turnNowAlerted) {
      turnNowAlerted = true;
      triggerBeep(120);
    }
    if (hasSpeed) {
      float speedKmh;
      if (parseSpeedKmh(spdStr, speedKmh)) {
        acceptPhoneGpsSpeed(speedKmh);
      } else {
        Serial.printf("Invalid navigation speed: %s\n", spdStr.c_str());
      }
    }
  }
}

void triggerNavBeepIfChanged(const String &prevDir, const String &prevStreet) {
  if (navDir == "READY") {
    if (navStreet == "Connected") {
      triggerBeep(80);
    }
    return;
  }
  if (navDir != prevDir || navStreet != prevStreet) {
    triggerBeep(80);
  }
}

void parseNavigationPayload(const String &payload) {
  // Phone commands: SPEEDSRC|GPS, SPEEDSRC|IMU, and SPEED|<km/h>.
  if (payload.startsWith("SPEEDSRC|")) {
    String source = payload.substring(9);
    source.trim();
    source.toUpperCase();
    if (source == "GPS") {
      setPhoneGpsSpeedMode(true);
    } else if (source == "IMU") {
      setPhoneGpsSpeedMode(false);
    } else {
      Serial.printf("Invalid speed source: %s\n", source.c_str());
    }
    return;
  }
  if (payload.startsWith("SPEED|")) {
    float speedKmh;
    if (parseSpeedKmh(payload.substring(6), speedKmh)) {
      acceptPhoneGpsSpeed(speedKmh);
    } else {
      Serial.printf("Invalid GPS speed: %s\n", payload.c_str());
    }
    return;
  }
  if (payload.startsWith("THEME|")) {
    pendingTheme = payload.substring(6).toInt();
    return;
  }
  if (payload.startsWith("BUZZER|")) {
    pendingBuzzer = payload.substring(7).toInt();
    return;
  }
  if (payload.startsWith("MODE|")) {
    pendingMode = payload.substring(5).toInt();
    return;
  }
  if (payload.startsWith("LIMIT|")) {
    int lim = payload.substring(6).toInt();
    pendingSpeedLimit = (lim <= 0) ? 0 : constrain(lim, 20, 140);
    return;
  }
  if (payload.startsWith("CRASH|")) {
    String cmd = payload.substring(6);
    cmd.trim();
    cmd.toUpperCase();
    if (cmd == "ACK" || cmd == "OK" || cmd == "CANCEL") {
      pendingCrashAck = true;
    } else if (cmd == "TEST") {
      pendingCrashTest = true;
    }
    return;
  }
  if (payload.startsWith("TIME|")) {
    String tStr = payload.substring(5);
    tStr.trim();
    int colon = tStr.indexOf(':');
    int hh = (colon > 0) ? tStr.substring(0, colon).toInt() : tStr.toInt();
    if (hh >= 0 && hh <= 23) {
      pendingClockHour = hh;
    }
    return;
  }
  if (payload.startsWith("AUTONIGHT|")) {
    pendingAutoNight = payload.substring(10).toInt() ? 1 : 0;
    return;
  }
  if (payload.startsWith("UNIT|")) {
    String u = payload.substring(5);
    u.trim();
    u.toUpperCase();
    pendingUnitMph = (u == "MPH") ? 1 : 0;
    return;
  }
  if (payload.startsWith("CALL|")) {
    String caller = payload.substring(5);
    caller.trim();
    if (caller.length() == 0) caller = "Incoming Call";
    showCommsPopup("INCOMING CALL", caller);
    triggerBeep(150);
    return;
  }
  if (payload.startsWith("MSG|")) {
    String body = payload.substring(4);
    int sep = body.indexOf('|');
    String sender = (sep > 0) ? body.substring(0, sep) : "New Message";
    String text = (sep > 0) ? body.substring(sep + 1) : body;
    sender.trim();
    text.trim();
    showCommsPopup("MSG: " + sender, text);
    triggerBeep(90);
    return;
  }
  if (payload.startsWith("OTA|")) {
    String rest = payload.substring(4);
    rest.trim();
    if (rest.startsWith("STA|")) {
      String creds = rest.substring(4);
      int sep = creds.indexOf('|');
      portENTER_CRITICAL(&bleMux);
      if (sep > 0) {
        pendingOtaSsid = creds.substring(0, sep);
        pendingOtaPass = creds.substring(sep + 1);
      } else {
        pendingOtaSsid = creds;
        pendingOtaPass = "";
      }
      pendingOtaSsid.trim();
      pendingOtaPass.trim();
      portEXIT_CRITICAL(&bleMux);
    } else {
      portENTER_CRITICAL(&bleMux);
      pendingOtaSsid = "";
      pendingOtaPass = "";
      portEXIT_CRITICAL(&bleMux);
    }
    pendingOtaStart = true;
    return;
  }
  if (payload.startsWith("TRIP|")) {
    String cmd = payload.substring(5);
    cmd.trim();
    cmd.toUpperCase();
    if (cmd == "RESET|A") {
      pendingTripResetA = true;
    } else if (cmd == "RESET|B") {
      pendingTripResetB = true;
    }
    return;
  }
  if (payload.startsWith("LEAN|RESET")) {
    pendingLeanReset = true;
    return;
  }
  if (payload.startsWith("SVC|RESET")) {
    pendingSvcReset = true;
    return;
  }
  if (payload.startsWith("TANK|")) {
    int km = payload.substring(5).toInt();
    pendingTankRangeKm = constrain(km, 50, 600);
    return;
  }

  String prevDir = navDir;
  String prevStreet = navStreet;

  if (payload.startsWith("MAP|")) {
    int p1 = payload.indexOf('|', 4);
    int p2 = (p1 > 0) ? payload.indexOf('|', p1 + 1) : -1;
    int p3 = (p2 > 0) ? payload.indexOf('|', p2 + 1) : -1;
    int p4 = (p3 > 0) ? payload.indexOf('|', p3 + 1) : -1;
    if (p1 > 4 && p2 > p1 && p3 > p2) {
      parseRoutePoints(payload.substring(4, p1));
      String dirStr = payload.substring(p1 + 1, p2);
      String distStr = payload.substring(p2 + 1, p3);
      if (p4 > p3) {
        applyNavFields(dirStr, distStr, payload.substring(p3 + 1, p4), true, payload.substring(p4 + 1));
      } else {
        applyNavFields(dirStr, distStr, payload.substring(p3 + 1), false, "");
      }
      navDirty = true;
      triggerNavBeepIfChanged(prevDir, prevStreet);
      return;
    }
  }
  int sep1 = payload.indexOf('|');
  int sep2 = (sep1 > 0) ? payload.indexOf('|', sep1 + 1) : -1;
  int sep3 = (sep2 > 0) ? payload.indexOf('|', sep2 + 1) : -1;
  if (sep1 > 0 && sep2 > sep1) {
    String dirStr = payload.substring(0, sep1);
    String distStr = payload.substring(sep1 + 1, sep2);
    if (sep3 > sep2) {
      applyNavFields(dirStr, distStr, payload.substring(sep2 + 1, sep3), true, payload.substring(sep3 + 1));
    } else {
      applyNavFields(dirStr, distStr, payload.substring(sep2 + 1), false, "");
    }
  } else {
    navDir = "INFO";
    navDist = "";
    navStreet = payload;
  }
  navDirty = true;
  triggerNavBeepIfChanged(prevDir, prevStreet);
}

class ClusterServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *pServer) override {
    bleConnected = true;
    navDirty = true;
    triggerBeep(80);
  }
  void onDisconnect(BLEServer *pServer) override {
    bleConnected = false;
    bool gpsSelected;
    portENTER_CRITICAL(&speedMux);
    gpsSelected = phoneGpsSpeedMode;
    bleSpeedActive = false;
    newPhoneSpeed = false;
    if (gpsSelected) resetSpeedRequested = true;
    portEXIT_CRITICAL(&speedMux);
    if (gpsSelected) currentSpeed = 0;
    routeCount = 0;
    navDir = "READY";
    navDist = "--";
    navStreet = "Connect Phone";
    navDirty = true;
    BLEDevice::startAdvertising();
  }
};

class NavCharCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *pCharacteristic) override {
    String rxValue = pCharacteristic->getValue();
    rxValue.trim();
    if (rxValue.length() > 0) {
      portENTER_CRITICAL(&bleMux);
      pendingNavPayload = rxValue;
      hasPendingNavPayload = true;
      portEXIT_CRITICAL(&bleMux);
    }
  }
};

int readAveragedMilliVolts(uint8_t pin) {
  long total = 0;
  for (int i = 0; i < 16; i++) {
    total += analogReadMilliVolts(pin);
  }
  return total / 16;
}

float calculateBatteryTargetPct(float volts) {
  if (volts <= BATT_MIN_V) return 0.0f;
  if (volts >= BATT_MAX_V) return 100.0f;
  return ((volts - BATT_MIN_V) / (BATT_MAX_V - BATT_MIN_V)) * 100.0f;
}

void updateChargingState() {
  bool hw = false;
#if CHARGER_SENSE_PIN >= 0
  hw = (digitalRead(CHARGER_SENSE_PIN) == HIGH);
#endif

  if (!batteryConnected) {
    chargerInit = false;
    chargingByVolt = false;
    charging = hw;
    return;
  }

  if (!chargerInit) {
    vFast = vSlow = vBase = batteryVolts;
    chargerInit = true;
    chargingByVolt = false;
  }

  vFast += 0.20f * (batteryVolts - vFast);
  if (!chargingByVolt) {
    vSlow += 0.01f * (batteryVolts - vSlow);
    if (vFast - vSlow > CHG_RISE_V) {
      chargingByVolt = true;
      vBase = vSlow;
    }
  } else {
    if (vFast < vBase + CHG_FALL_MARGIN_V) {
      chargingByVolt = false;
      vSlow = vFast;
    }
  }
  charging = chargingByVolt || hw;
}

void updateSensors() {
  static bool firstRun = true;
  static bool prevConnected = false;

  int battMv = readAveragedMilliVolts(BATTERY_PIN);
  float measuredVolts = (battMv / 1000.0f) * BATT_DIVIDER_RATIO;
  float targetPct = 0.0f;
  if (measuredVolts < BATT_DISCONNECTED_V) {
    batteryConnected = false;
    batteryVolts = 0.0f;
    targetPct = 0.0f;
  } else {
    batteryConnected = true;
    batteryVolts = measuredVolts;
    targetPct = calculateBatteryTargetPct(batteryVolts);
  }

  if (!firstRun && batteryConnected && !prevConnected && measuredVolts >= 3.0f) pendingSplash = true;
  prevConnected = batteryConnected;
  firstRun = false;

  if (batteryConnected && batteryVolts >= 3.0f) {
    if (!battHealthInit) {
      minStartupVolts = batteryVolts;
      battHealthInit = true;
    } else if (batteryVolts < minStartupVolts) {
      minStartupVolts = batteryVolts;
    }
    battWeak = !charging && (minStartupVolts < 9.6f || batteryVolts < 10.2f);
  } else {
    battHealthInit = false;
    minStartupVolts = 99.0f;
    battWeak = false;
  }

  float diffPct = targetPct - smoothBatteryPct;
  if (fabs(diffPct) >= 0.25f) {
    float step = constrain(diffPct * 0.35f, -1.0f, 1.0f);
    smoothBatteryPct += step;
  } else {
    smoothBatteryPct = targetPct;
  }
  batteryPct = constrain((int)round(smoothBatteryPct), 0, 100);

  updateChargingState();

  int fuelMv = readAveragedMilliVolts(POT_PIN);
  fuelPct = constrain(map(fuelMv, 50, 3250, 0, 100), 0, 100);

  if (!fuelSmoothInit) {
    smoothFuelPct = (float)fuelPct;
    fuelSmoothInit = true;
  } else {
    smoothFuelPct += 0.03f * ((float)fuelPct - smoothFuelPct);
  }
  dteKm = (smoothFuelPct <= 3.0f) ? 0 : (int)roundf((smoothFuelPct / 100.0f) * estFullRangeKm);

  if (millis() > SPLASH_MS + 4000) {
    if (fuelPct < 15) {
      if (!lowFuelAlerted) {
        lowFuelAlerted = true;
        showAlertBanner("LOW FUEL! (" + String(fuelPct) + "%)");
        triggerBeep(180);
      }
    } else if (fuelPct >= 20) {
      lowFuelAlerted = false;
    }

    bool isLowBatt = batteryConnected && !charging && (batteryPct < 20);
    if (isLowBatt) {
      if (!lowBattAlerted) {
        lowBattAlerted = true;
        showAlertBanner("LOW BATT! (" + String(batteryVolts, 1) + "V)");
        triggerBeep(180);
      }
    } else if (!batteryConnected || charging || batteryPct >= 25) {
      lowBattAlerted = false;
    }
  }
}

void drawDirectionArrow(int cx, int cy, int size, const String &dir, uint16_t bgCol = TFT_BLACK) {
  tft.fillRect(cx - size, cy - size, size * 2, size * 2, bgCol);
  uint16_t col = T->primary;
  if (dir == "LEFT") {
    tft.fillTriangle(cx - size + 2, cy, cx + 2, cy - size + 4, cx + 2, cy + size - 4, col);
    tft.fillRect(cx + 2, cy - size / 3, size - 4, (size * 2) / 3, col);
  } else if (dir == "RIGHT") {
    tft.fillTriangle(cx + size - 2, cy, cx - 2, cy - size + 4, cx - 2, cy + size - 4, col);
    tft.fillRect(cx - size + 2, cy - size / 3, size - 4, (size * 2) / 3, col);
  } else if (dir == "STRAIGHT") {
    tft.fillTriangle(cx, cy - size + 2, cx - size + 4, cy + 2, cx + size - 4, cy + 2, col);
    tft.fillRect(cx - size / 3, cy + 2, (size * 2) / 3, size - 4, col);
  } else if (dir == "ARRIVED") {
    tft.fillCircle(cx, cy, size - 3, TFT_GREEN);
    tft.fillCircle(cx, cy, size / 2, bgCol);
  } else {
    tft.drawCircle(cx, cy, size - 4, TFT_DARKGREY);
  }
}

void drawCurvedBand(int cx, int cy, int rOuter, int thickness, float startDeg, float endDeg, uint16_t color) {
  float step = 2.0f;
  float dir = (endDeg >= startDeg) ? step : -step;
  for (float a = startDeg; (dir > 0) ? (a <= endDeg) : (a >= endDeg); a += dir) {
    float rad = a * PI / 180.0f;
    int x1 = cx + cos(rad) * (rOuter - thickness);
    int y1 = cy + sin(rad) * (rOuter - thickness);
    int x2 = cx + cos(rad) * rOuter;
    int y2 = cy + sin(rad) * rOuter;
    tft.drawLine(x1, y1, x2, y2, color);
  }
}

void drawSideArcGauge(bool leftSide, int pct, uint16_t activeCol) {
  int cx = leftSide ? 116 : 364;
  int cy = 144;
  int rOuter = 112;
  int thick = 10;
  float startA = leftSide ? 215.0f : -35.0f;
  float sweepA = leftSide ? -70.0f : 70.0f;
  float fillEndA = startA + (sweepA * constrain(pct, 0, 100)) / 100.0f;
  drawCurvedBand(cx, cy, rOuter, thick, startA, startA + sweepA, T->track);
  if (pct > 0) {
    drawCurvedBand(cx, cy, rOuter, thick, startA, fillEndA, activeCol);
  }
  int ix = leftSide ? 56 : 410;
  int iy = 88;
  tft.fillRect(ix - 18, iy - 10, 36, 20, TFT_BLACK);
  if (leftSide) {
    tft.drawRoundRect(ix - 13, iy - 7, 22, 14, 2, activeCol);
    tft.fillRect(ix - 10, iy - 4, max(2, (16 * pct) / 100), 8, activeCol);
    tft.fillRect(ix + 9, iy - 3, 3, 6, activeCol);
  } else {
    tft.drawRoundRect(ix - 9, iy - 8, 15, 16, 2, activeCol);
    tft.fillRect(ix - 6, iy - 5, 9, 4, activeCol);
    tft.drawLine(ix + 6, iy - 2, ix + 10, iy - 6, activeCol);
    tft.drawLine(ix + 10, iy - 6, ix + 10, iy + 5, activeCol);
  }
}

void eraseNeedleLine(int spd) {
  if (spd < 0) return;
  float rad = (142.0f + (spd / 140.0f) * 256.0f) * PI / 180.0f;
  int x1 = BIKE_DIAL_CX + cos(rad) * 32;
  int y1 = BIKE_DIAL_CY + sin(rad) * 32;
  int x2 = BIKE_DIAL_CX + cos(rad) * (BIKE_DIAL_R - 8);
  int y2 = BIKE_DIAL_CY + sin(rad) * (BIKE_DIAL_R - 8);
  tft.drawLine(x1 - 1, y1, x2 - 1, y2, TFT_BLACK);
  tft.drawLine(x1 + 1, y1, x2 + 1, y2, TFT_BLACK);
  tft.drawLine(x1, y1, x2, y2, TFT_BLACK);
}

void drawNeedle(int spd, bool overspeed = false) {
  float angleDeg = 142.0f + (constrain(spd, 0, 140) / 140.0f) * 256.0f;
  float rad = angleDeg * PI / 180.0f;
  int x1 = BIKE_DIAL_CX + cos(rad) * 32;
  int y1 = BIKE_DIAL_CY + sin(rad) * 32;
  int x2 = BIKE_DIAL_CX + cos(rad) * (BIKE_DIAL_R - 8);
  int y2 = BIKE_DIAL_CY + sin(rad) * (BIKE_DIAL_R - 8);
  uint16_t mainCol = overspeed ? TFT_RED : T->needle;
  uint16_t dimCol = overspeed ? 0x7800 : T->needleDim;
  tft.drawLine(x1 - 1, y1, x2 - 1, y2, dimCol);
  tft.drawLine(x1 + 1, y1, x2 + 1, y2, dimCol);
  tft.drawLine(x1, y1, x2, y2, mainCol);
}

void drawCenterSpeed(int spd, bool overspeed = false) {
  tft.fillCircle(BIKE_DIAL_CX, BIKE_DIAL_CY, 30, T->panel);
  tft.drawCircle(BIKE_DIAL_CX, BIKE_DIAL_CY, 30, overspeed ? TFT_RED : T->dim);
  tft.setTextDatum(MC_DATUM);
  tft.setTextColor(overspeed ? TFT_RED : T->primary, T->panel);
  tft.drawString(String(toDisplaySpd(spd)), BIKE_DIAL_CX, BIKE_DIAL_CY - 6, 4);
  tft.setTextColor(overspeed ? TFT_RED : TFT_LIGHTGREY, T->panel);
  tft.drawString(overspeed ? "LIMIT" : speedUnitStr(), BIKE_DIAL_CX, BIKE_DIAL_CY + 14, 1);
}

void drawSpeedSourceIndicator(bool force = false) {
  bool gpsFresh;
  bool gpsSelected = getPhoneGpsStatus(gpsFresh);
  int status = gpsSelected ? (gpsFresh ? 2 : 3) : 1;
  if (!force && status == lastRenderedSpeedSource) return;

  tft.fillRect(292, 4, 68, 22, TFT_BLACK);
  tft.setTextDatum(MR_DATUM);
  tft.setTextColor(status == 1 ? T->primary : (status == 2 ? TFT_GREEN : TFT_ORANGE), TFT_BLACK);
  tft.drawString(status == 1 ? "IMU" : (status == 2 ? "GPS" : "GPS?"), 358, 15, 2);
  lastRenderedSpeedSource = status;
}

void drawStatusIndicators() {
  tft.setTextDatum(ML_DATUM);
  tft.fillRect(10, 4, 120, 22, TFT_BLACK);
  tft.setTextColor(mpuReady ? T->primary : TFT_RED, TFT_BLACK);
  tft.drawString(mpuReady ? "MPU OK" : "MPU ERR", 12, 15, 2);

  tft.fillRect(132, 4, 56, 22, TFT_BLACK);
  if (charging) {
    drawLightningBolt(142, 15, 9, TFT_GREEN);
    tft.setTextColor(TFT_GREEN, TFT_BLACK);
    tft.drawString("CHG", 152, 15, 2);
  }

  tft.fillRect(190, 4, 100, 22, TFT_BLACK);
  tft.setTextDatum(MC_DATUM);
  tft.setTextColor(T->dim, TFT_BLACK);
  tft.drawString(T->name, 240, 15, 2);

  drawSpeedSourceIndicator(true);
  tft.setTextDatum(MR_DATUM);
  tft.fillRect(360, 4, 34, 22, TFT_BLACK);
  tft.setTextColor(T->dim, TFT_BLACK);
  tft.drawString("(N)", 390, 15, 2);
  tft.fillRect(396, 4, 78, 22, TFT_BLACK);
  tft.setTextColor(bleConnected ? T->primary : TFT_ORANGE, TFT_BLACK);
  tft.drawString(bleConnected ? "BLE ON" : "BLE WAIT", 468, 15, 2);
}

void drawDialFrame() {
  tft.drawCircle(BIKE_DIAL_CX, BIKE_DIAL_CY, BIKE_DIAL_R + 4, T->dim);
  tft.drawCircle(BIKE_DIAL_CX, BIKE_DIAL_CY, BIKE_DIAL_R, T->primary);
  tft.drawCircle(BIKE_DIAL_CX, BIKE_DIAL_CY, BIKE_DIAL_R - 2, T->ring);
  tft.drawLine(12, 68, 84, 118, T->dim);
  tft.drawLine(12, 218, 84, 168, T->dim);
  tft.drawLine(468, 68, 396, 118, T->dim);
  tft.drawLine(468, 218, 396, 168, T->dim);
  tft.setTextDatum(MC_DATUM);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  for (int spd = 0; spd <= 140; spd += 10) {
    float angleDeg = 142.0f + (spd / 140.0f) * 256.0f;
    float rad = angleDeg * PI / 180.0f;
    bool major = (spd % 20 == 0);
    int rOut = BIKE_DIAL_R - 4;
    int rIn = major ? (BIKE_DIAL_R - 13) : (BIKE_DIAL_R - 9);
    tft.drawLine(BIKE_DIAL_CX + cos(rad) * rIn, BIKE_DIAL_CY + sin(rad) * rIn,
                 BIKE_DIAL_CX + cos(rad) * rOut, BIKE_DIAL_CY + sin(rad) * rOut,
                 major ? T->primary : T->dim);
    if (major) {
      int tx = BIKE_DIAL_CX + cos(rad) * (BIKE_DIAL_R - 25);
      int ty = BIKE_DIAL_CY + sin(rad) * (BIKE_DIAL_R - 25);
      tft.drawString(String(spd), tx, ty, 2);
    }
  }
}

void drawBottomNavCard() {
  if (crashState == CRASH_VERIFY) {
    int deg = (int)roundf(max(fabsf(leanAngle), fabsf(pitchAngle)));
    tft.fillRoundRect(140, 246, 200, 68, 10, 0x3180);
    tft.drawRoundRect(140, 246, 200, 68, 10, TFT_YELLOW);
    tft.setTextDatum(MC_DATUM);
    tft.setTextColor(TFT_YELLOW, 0x3180);
    tft.drawString("TILT " + String(deg) + " DEG!", 240, 266, 2);
    tft.setTextColor(TFT_WHITE, 0x3180);
    tft.drawString("ALERT IN " + String(crashVerifySec) + "s...", 240, 292, 2);
    return;
  }
  if (millis() < alertBannerUntilMs && activeAlertBanner.length() > 0) {
    tft.fillRoundRect(140, 246, 200, 68, 10, 0x4000);
    tft.drawRoundRect(140, 246, 200, 68, 10, TFT_RED);
    tft.setTextDatum(MC_DATUM);
    tft.setTextColor(TFT_YELLOW, 0x4000);
    tft.drawString("WARNING", 240, 266, 2);
    tft.setTextColor(TFT_WHITE, 0x4000);
    tft.drawString(activeAlertBanner, 240, 292, 2);
    return;
  }
  bool turnFlash = isTurnNowActive() && ((millis() / 350) % 2 == 0);
  uint16_t cardBg = turnFlash ? 0x3180 : T->panel;
  uint16_t borderCol = turnFlash ? TFT_YELLOW : (isTurnNowActive() ? TFT_ORANGE : T->dim);
  tft.fillRoundRect(140, 246, 200, 68, 10, cardBg);
  tft.drawRoundRect(140, 246, 200, 68, 10, borderCol);
  drawDirectionArrow(170, 276, 15, navDir, cardBg);
  tft.setTextDatum(ML_DATUM);
  tft.setTextColor(turnFlash ? TFT_YELLOW : T->primary, cardBg);
  tft.drawString(turnFlash ? ("NOW " + navDist) : navDist, 196, 262, 2);
  tft.setTextColor(TFT_WHITE, cardBg);
  tft.drawString(navStreet.substring(0, 14), 196, 286, 2);

  // Distance countdown bar at bottom of nav card
  if (navDir != "READY" && navDistMeters > 0) {
    int barX = 152, barY = 304, barW = 176, barH = 4;
    tft.fillRect(barX, barY, barW, barH, T->track);
    float frac = 1.0f - constrain((float)navDistMeters / (float)max(navStepMaxMeters, 1), 0.0f, 1.0f);
    int fillW = max(6, (int)roundf(frac * barW));
    tft.fillRect(barX, barY, fillW, barH, isTurnNowActive() ? TFT_YELLOW : T->primary);
  }
}

void drawBikeModeStatic() {
  tft.fillScreen(TFT_BLACK);
  drawStatusIndicators();
  drawDialFrame();
  drawBottomNavCard();
  tft.setTextDatum(MC_DATUM);
  tft.setTextColor(T->primary, TFT_BLACK);
  tft.drawString("BATTERY", 56, 246, 2);
  tft.setTextColor(T->secondary, TFT_BLACK);
  tft.drawString("FUEL", 410, 246, 2);
  prevSpeed = -1;
  prevOverspeed = false;
  prevBatteryPct = -1;
  prevBatteryVolts = -1.0f;
  prevFuelPct = -1;
  prevLeanInt = 999;
  navDirty = true;
  staticUiDrawn = true;
}

void runStartupSweep() {
  drawBikeModeStatic();
  for (int s = 0; s <= 140; s += 5) {
    eraseNeedleLine(prevSpeed);
    drawDialFrame();
    drawNeedle(s);
    drawCenterSpeed(s);
    prevSpeed = s;
    int pct = (s * 100) / 140;
    drawSideArcGauge(true, pct, T->primary);
    drawSideArcGauge(false, pct, T->secondary);
    delay(10);
  }
  for (int s = 140; s >= 0; s -= 5) {
    eraseNeedleLine(prevSpeed);
    drawDialFrame();
    drawNeedle(s);
    drawCenterSpeed(s);
    prevSpeed = s;
    int pct = (s * 100) / 140;
    drawSideArcGauge(true, pct, T->primary);
    drawSideArcGauge(false, pct, T->secondary);
    delay(10);
  }
  displaySpeed = 0.0f;
  animBattPct = 0.0f;
  animFuelPct = 0.0f;
  prevSpeed = -1;
  prevBatteryPct = -1;
  prevBatteryVolts = -1.0f;
  prevFuelPct = -1;
}

void updateBikeMode() {
  if (!staticUiDrawn) drawBikeModeStatic();

  int target = currentSpeed;
  if (fabs(target - displaySpeed) < 0.35f) {
    displaySpeed = target;
  } else {
    displaySpeed += (target - displaySpeed) * 0.28f;
  }
  animBattPct += (batteryPct - animBattPct) * 0.25f;
  animFuelPct += (fuelPct - animFuelPct) * 0.25f;

  int shownSpeed = (int)round(displaySpeed);
  bool overspeed = (speedLimitKmh > 0 && shownSpeed > speedLimitKmh);
  if (shownSpeed != prevSpeed || overspeed != prevOverspeed) {
    eraseNeedleLine(prevSpeed);
    drawDialFrame();
    drawNeedle(shownSpeed, overspeed);
    drawCenterSpeed(shownSpeed, overspeed);
    prevSpeed = shownSpeed;
    prevOverspeed = overspeed;
  }

  int leanInt = (int)round(leanAngle);
  if (leanInt != prevLeanInt) {
    tft.fillRect(188, 214, 104, 16, TFT_BLACK);
    tft.setTextDatum(MC_DATUM);
    tft.setTextColor(T->accent, TFT_BLACK);
    tft.drawString("TILT: " + String(leanInt) + " deg", BIKE_DIAL_CX, 222, 1);
    prevLeanInt = leanInt;
  }

  bool blinkState = (millis() / 400) % 2 == 0;
  bool blinkChanged = (blinkState != prevBlinkState);
  bool lowBatt = (!batteryConnected || batteryPct < 20) && !charging;
  bool lowFuel = (fuelPct < 15);

  unsigned long nowMs = millis();
  bool chgTick = false;
  if (charging && (nowMs - lastChgAnimMs >= CHG_ANIM_MS)) {
    lastChgAnimMs = nowMs;
    chgFrame = (chgFrame + 1) % 7;
    chgTick = true;
  }
  bool chgChanged = (charging != prevCharging);
  if (chgChanged) {
    prevCharging = charging;
    chgFrame = 0;
    navDirty = true;
    if (charging && batteryVolts >= 5.0f) triggerBeep(60);
  }

  if (batteryPct != prevBatteryPct || fabs(batteryVolts - prevBatteryVolts) >= 0.1f ||
      (lowBatt && blinkChanged) || chgTick || chgChanged) {
    uint16_t bCol = charging ? TFT_GREEN : (lowBatt ? (blinkState ? TFT_RED : 0x4000) : T->primary);
    int arcPct;
    if (charging) {
      arcPct = batteryPct + ((100 - batteryPct) * chgFrame) / 6;
    } else {
      arcPct = (int)round(animBattPct);
    }
    drawSideArcGauge(true, arcPct, bCol);
    tft.setTextDatum(MC_DATUM);
    tft.fillRect(14, 108, 86, 86, TFT_BLACK);
    tft.setTextColor(TFT_WHITE, TFT_BLACK);
    tft.drawString(String(batteryPct) + "%", 56, 124, 4);
    tft.setTextColor(bCol, TFT_BLACK);
    tft.drawString(String(batteryVolts, 1) + "V", 56, 152, 2);
    tft.setTextColor(bCol, TFT_BLACK);
    if (charging) {
      if (chgFrame % 2 == 0) drawLightningBolt(30, 174, 9, TFT_YELLOW);
      tft.drawString("CHARGING", 66, 174, 2);
    } else {
      tft.drawString(getBatteryLevelText(batteryConnected, batteryPct), 56, 174, 2);
    }
    prevBatteryPct = batteryPct;
    prevBatteryVolts = batteryVolts;
  }

  if (fuelPct != prevFuelPct || (lowFuel && blinkChanged)) {
    uint16_t fCol = lowFuel ? (blinkState ? TFT_RED : 0x4000) : T->secondary;
    drawSideArcGauge(false, (int)round(animFuelPct), fCol);
    tft.setTextDatum(MC_DATUM);
    tft.fillRect(368, 108, 86, 86, TFT_BLACK);
    tft.setTextColor(TFT_WHITE, TFT_BLACK);
    tft.drawString(String(fuelPct) + "%", 410, 126, 4);
    tft.setTextColor(fCol, TFT_BLACK);
    tft.drawString(getFuelLevelText(fuelPct), 410, 154, 2);
    tft.setTextColor(TFT_LIGHTGREY, TFT_BLACK);
    int dispDte = (int)round(toDisplayDist(dteKm));
    tft.drawString("~" + String(dispDte) + distUnitStr(), 410, 178, 2);
    prevFuelPct = fuelPct;
  }
  prevBlinkState = blinkState;

  static unsigned long lastCornerOdoMs = 0;
  if (nowMs - lastCornerOdoMs >= 1000) {
    lastCornerOdoMs = nowMs;
    tft.setTextDatum(MC_DATUM);
    tft.fillRect(10, 264, 120, 34, TFT_BLACK);
    tft.setTextColor(T->dim, TFT_BLACK);
    tft.drawString("ODO " + String(toDisplayDist(odoKm), 1) + distUnitStr(), 70, 276, 2);
    tft.fillRect(350, 264, 120, 34, TFT_BLACK);
    tft.drawString("TRIP " + String(toDisplayDist(tripAKm), 1) + distUnitStr(), 410, 276, 2);
  }

  static bool prevTurnFlash = false;
  bool turnFlashNow = isTurnNowActive() && ((nowMs / 350) % 2 == 0);
  if (isTurnNowActive() && turnFlashNow != prevTurnFlash) {
    navDirty = true;
  }
  prevTurnFlash = turnFlashNow;

  if (navDirty) {
    drawStatusIndicators();
    drawBottomNavCard();
    navDirty = false;
  }
}

void drawMapRouteCanvas() {
  tft.fillRoundRect(ROUTE_CANVAS_X, ROUTE_CANVAS_Y, ROUTE_CANVAS_W, ROUTE_CANVAS_H, 8, T->panel);
  tft.drawRoundRect(ROUTE_CANVAS_X, ROUTE_CANVAS_Y, ROUTE_CANVAS_W, ROUTE_CANVAS_H, 8, T->dim);
  for (int gx = ROUTE_CANVAS_X + 36; gx < ROUTE_CANVAS_X + ROUTE_CANVAS_W - 10; gx += 36) {
    tft.drawFastVLine(gx, ROUTE_CANVAS_Y + 6, ROUTE_CANVAS_H - 12, T->grid);
  }
  for (int gy = ROUTE_CANVAS_Y + 36; gy < ROUTE_CANVAS_Y + ROUTE_CANVAS_H - 10; gy += 36) {
    tft.drawFastHLine(ROUTE_CANVAS_X + 6, gy, ROUTE_CANVAS_W - 12, T->grid);
  }
  if (routeCount >= 2) {
    for (int i = 0; i < routeCount - 1; i++) {
      tft.drawLine(routeX[i], routeY[i], routeX[i + 1], routeY[i + 1], T->dim);
      tft.drawLine(routeX[i], routeY[i] + 1, routeX[i + 1], routeY[i + 1] + 1, T->primary);
      tft.drawLine(routeX[i] + 1, routeY[i], routeX[i + 1] + 1, routeY[i + 1], T->primary);
    }
    tft.fillCircle(routeX[routeCount - 1], routeY[routeCount - 1], 5, TFT_RED);
    tft.fillCircle(routeX[0], routeY[0], 6, TFT_GREEN);
    tft.drawCircle(routeX[0], routeY[0], 9, TFT_WHITE);
  } else {
    int midX = ROUTE_CANVAS_X + ROUTE_CANVAS_W / 2;
    int midY = ROUTE_CANVAS_Y + ROUTE_CANVAS_H / 2;
    tft.drawLine(midX - 50, midY + 45, midX + 55, midY - 45, T->dim);
    tft.fillCircle(midX, midY, 5, T->primary);
    tft.setTextDatum(MC_DATUM);
    tft.setTextColor(TFT_LIGHTGREY, T->panel);
    tft.drawString("Waiting Route Points", midX, midY + 26, 2);
  }
}

void drawMapModeStatic() {
  tft.fillScreen(TFT_BLACK);
  drawStatusIndicators();
  tft.drawRoundRect(MAP_BOX_X, MAP_BOX_Y, MAP_BOX_W, MAP_BOX_H, 10, T->dim);
  tft.drawFastHLine(0, 268, 480, T->grid);
  navDirty = true;
  prevSpeed = -1;
  prevBatteryPct = -1;
  prevBatteryVolts = -1.0f;
  prevFuelPct = -1;
  staticUiDrawn = true;
}

void updateMapMode() {
  if (!staticUiDrawn) drawMapModeStatic();

  if (charging != prevCharging) {
    prevCharging = charging;
    drawStatusIndicators();
    prevBatteryPct = -1;
  }

  static bool prevMapTurnFlash = false;
  bool mapTurnFlash = isTurnNowActive() && ((millis() / 350) % 2 == 0);
  if (isTurnNowActive() && mapTurnFlash != prevMapTurnFlash) {
    navDirty = true;
  }
  prevMapTurnFlash = mapTurnFlash;

  if (navDirty) {
    drawStatusIndicators();
    tft.fillRect(16, 40, 448, 212, TFT_BLACK);
    if (!bleConnected) {
      tft.setTextDatum(MC_DATUM);
      tft.setTextColor(T->primary, TFT_BLACK);
      tft.drawString("PHONE MAP DISCONNECTED", 240, 120, 4);
      tft.setTextColor(TFT_WHITE, TFT_BLACK);
      tft.drawString("Connect 'VisteonCluster' in App", 240, 160, 2);
    } else {
      drawMapRouteCanvas();
      drawDirectionArrow(282, 92, 28, navDir);
      tft.setTextDatum(ML_DATUM);
      tft.setTextColor(mapTurnFlash ? TFT_YELLOW : T->primary, TFT_BLACK);
      tft.drawString(mapTurnFlash ? "TURN NOW!" : navDir, 324, 74, 2);
      tft.setTextColor(mapTurnFlash ? TFT_YELLOW : T->accent, TFT_BLACK);
      tft.drawString(navDist, 324, 104, 4);
      tft.setTextColor(TFT_WHITE, TFT_BLACK);
      tft.drawString(navStreet.substring(0, 14), 258, 162, 2);
      if (navDir != "READY" && navDistMeters > 0) {
        int barX = 258, barY = 194, barW = 192, barH = 8;
        tft.drawRoundRect(barX - 1, barY - 1, barW + 2, barH + 2, 3, T->dim);
        tft.fillRect(barX, barY, barW, barH, T->track);
        float frac = 1.0f - constrain((float)navDistMeters / (float)max(navStepMaxMeters, 1), 0.0f, 1.0f);
        int fillW = max(6, (int)roundf(frac * barW));
        tft.fillRect(barX, barY, fillW, barH, isTurnNowActive() ? TFT_YELLOW : T->primary);
      }
    }
    navDirty = false;
  }
  int spd = currentSpeed;
  if (spd != prevSpeed || fuelPct != prevFuelPct || batteryPct != prevBatteryPct) {
    tft.fillRect(10, 274, 460, 40, TFT_BLACK);
    tft.setTextDatum(ML_DATUM);
    tft.setTextColor(TFT_WHITE, TFT_BLACK);
    tft.drawString("SPD: " + String(toDisplaySpd(spd)) + " " + speedUnitStr(), 20, 294, 2);
    tft.drawString("FUEL: " + String(fuelPct) + "% (~" + String((int)round(toDisplayDist(dteKm))) + distUnitStr() + ")", 158, 294, 2);
    tft.drawString("BATT: " + String(batteryPct) + "% (" + String(batteryVolts, 1) + "V)" + (charging ? " CHG" : ""), 325, 294, 2);
    prevSpeed = spd;
    prevFuelPct = fuelPct;
    prevBatteryPct = batteryPct;
  }
}

void drawInsightsModeStatic() {
  tft.fillScreen(TFT_BLACK);
  drawStatusIndicators();
  tft.drawRoundRect(12, 34, 222, 132, 10, T->dim);
  tft.drawRoundRect(246, 34, 222, 132, 10, T->dim);
  tft.drawRoundRect(12, 176, 222, 132, 10, T->dim);
  tft.drawRoundRect(246, 176, 222, 132, 10, T->dim);

  tft.setTextDatum(ML_DATUM);
  tft.setTextColor(T->primary, TFT_BLACK);
  tft.drawString("TRIP & ODOMETER", 24, 50, 2);
  tft.drawString("SPEED & TIME", 258, 50, 2);
  tft.drawString("DYNAMICS & RANGE", 24, 192, 2);
  tft.drawString("SCORE & BATTERY", 258, 192, 2);

  lastInsightsUiMs = 0;
  staticUiDrawn = true;
}

void updateInsightsMode() {
  if (!staticUiDrawn) drawInsightsModeStatic();

  unsigned long nowMs = millis();
  if (nowMs - lastInsightsUiMs < 500) return;
  lastInsightsUiMs = nowMs;

  drawStatusIndicators();

  // Clear interior of the 4 cards
  tft.fillRect(20, 62, 206, 98, TFT_BLACK);
  tft.fillRect(254, 62, 206, 98, TFT_BLACK);
  tft.fillRect(20, 204, 206, 98, TFT_BLACK);
  tft.fillRect(254, 204, 206, 98, TFT_BLACK);

  tft.setTextDatum(ML_DATUM);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  const char* dUnit = distUnitStr();
  const char* sUnit = speedUnitStr();
  tft.drawString("ODO: " + String(toDisplayDist(odoKm), 1) + " " + dUnit, 24, 76, 2);
  tft.drawString("TRIP A: " + String(toDisplayDist(tripAKm), 1) + " " + dUnit, 24, 100, 2);
  tft.drawString("TRIP B: " + String(toDisplayDist(tripBKm), 1) + " " + dUnit, 24, 124, 2);
  int svcDist = (int)round(toDisplayDist((double)getServiceDueKm()));
  tft.setTextColor(svcDist <= 0 ? TFT_RED : T->accent, TFT_BLACK);
  tft.drawString(svcDist <= 0 ? ("SVC OVERDUE " + String(abs(svcDist)) + dUnit) : ("SVC IN " + String(svcDist) + " " + dUnit), 24, 148, 2);

  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  unsigned long sec = rideMovingMs / 1000UL;
  char timeBuf[16];
  snprintf(timeBuf, sizeof(timeBuf), "%02lu:%02lu", sec / 60UL, sec % 60UL);
  tft.drawString("MAX SPD: " + String(toDisplaySpd(maxTripSpeed)) + " " + sUnit, 258, 76, 2);
  tft.drawString("AVG SPD: " + String(toDisplaySpd(getAvgTripSpeed())) + " " + sUnit, 258, 100, 2);
  tft.drawString("RIDE TIME: " + String(timeBuf), 258, 124, 2);
  tft.setTextColor(T->dim, TFT_BLACK);
  tft.drawString("BTN: Next Screen", 258, 148, 2);

  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.drawString("RANGE: ~" + String((int)round(toDisplayDist(dteKm))) + " " + dUnit, 24, 218, 2);
  tft.drawString("SLOPE: " + String(slopePct >= 0 ? "+" : "") + String(slopePct) + "%", 24, 242, 2);
  tft.setTextColor(T->accent, TFT_BLACK);
  tft.drawString("MAX L: " + String((int)roundf(maxLeanLeftDeg)) + "  R: " + String((int)roundf(maxLeanRightDeg)) + " deg", 24, 266, 2);

  tft.setTextColor(ridingScore >= 80 ? TFT_GREEN : (ridingScore >= 55 ? TFT_YELLOW : TFT_RED), TFT_BLACK);
  tft.drawString("ECO SCORE: " + String(ridingScore) + "/100", 258, 218, 2);
  tft.setTextColor(battWeak ? TFT_RED : TFT_GREEN, TFT_BLACK);
  String bHealth = !batteryConnected ? "NO BATT" : (charging ? "CHARGING" : (battWeak ? "WEAK BATT" : "HEALTHY"));
  tft.drawString("BATT: " + bHealth, 258, 242, 2);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  String minVStr = (minStartupVolts < 50.0f) ? (String(minStartupVolts, 1) + "V") : "--";
  tft.drawString("MIN VOLT: " + minVStr, 258, 266, 2);
}

void renderCrashAlert() {
  uint8_t st = crashState;
  int sec = crashCountdownSec;

  if (st == CRASH_COUNTDOWN) {
    if (!staticUiDrawn || prevRenderedCrashState != st) {
      tft.fillScreen(0x4000);
      tft.drawRoundRect(14, 14, 452, 292, 14, TFT_YELLOW);
      tft.setTextDatum(MC_DATUM);
      tft.setTextColor(TFT_YELLOW, 0x4000);
      tft.drawString("CRASH DETECTED!", 240, 56, 4);
      tft.setTextColor(TFT_WHITE, 0x4000);
      tft.drawString("Emergency alert in:", 240, 96, 2);
      tft.drawRoundRect(90, 232, 300, 48, 12, TFT_WHITE);
      tft.drawString("PRESS BUTTON: I'M OK", 240, 256, 4);
      prevRenderedCrashState = st;
      prevRenderedCrashSec = -1;
      staticUiDrawn = true;
    }
    if (sec != prevRenderedCrashSec) {
      tft.fillRect(150, 118, 180, 94, 0x4000);
      tft.setTextDatum(MC_DATUM);
      tft.setTextColor(TFT_WHITE, 0x4000);
      tft.setTextSize(2);
      tft.drawString(String(sec), 240, 165, 4);
      tft.setTextSize(1);
      prevRenderedCrashSec = sec;
    }
  } else {
    if (!staticUiDrawn || prevRenderedCrashState != st) {
      tft.fillScreen(TFT_RED);
      tft.setTextDatum(MC_DATUM);
      tft.setTextColor(TFT_WHITE, TFT_RED);
      tft.drawString("EMERGENCY ALERT!", 240, 108, 4);
      tft.drawString("Phone notifying emergency contact", 240, 152, 2);
      tft.drawString("Press Button to Cancel", 240, 206, 2);
      prevRenderedCrashState = st;
      staticUiDrawn = true;
    }
  }
}

void handleButton() {
  static bool wasDown = false, longDone = false;
  static unsigned long downMs = 0;
  unsigned long now = millis();
  bool down = (digitalRead(BUTTON_PIN) == LOW);

  if (down && !wasDown) {
    wasDown = true;
    longDone = false;
    downMs = now;
  } else if (down && wasDown && !longDone && now - downMs >= LONG_PRESS_MS) {
    longDone = true;
    if (!crashAlert) {
      applyTheme(themeIdx + 1);
      triggerBeep(120);
      tft.fillScreen(TFT_BLACK);
      showThemeToast();
    }
  } else if (!down && wasDown) {
    wasDown = false;
    if (!longDone && now - downMs >= 30) {
      if (crashAlert || crashState != CRASH_NONE) {
        resetCrashState();
        triggerBeep(60);
      } else {
        uiMode = (uiMode + 1) % 3;
        staticUiDrawn = false;
        triggerBeep(50);
      }
    }
  }
}

void sendBleTelemetry() {
  if (!bleConnected || pTelemChar == nullptr) return;
  bool gpsFresh;
  bool gpsSelected = getPhoneGpsStatus(gpsFresh);
  String speedSource = gpsSelected ? "GPS" : "IMU";
  bool isOverspeed = (speedLimitKmh > 0 && currentSpeed > speedLimitKmh);
  String minVJson = (minStartupVolts < 50.0f) ? String(minStartupVolts, 1) : "null";
  String json = "{\"fuel\":" + String(fuelPct) +
                ",\"batt\":" + String(batteryVolts, 1) +
                ",\"battPct\":" + String(batteryPct) +
                ",\"charging\":" + String(charging ? 1 : 0) +
                ",\"lean\":" + String((int)round(leanAngle)) +
                ",\"pitch\":" + String((int)round(pitchAngle)) +
                ",\"speed\":" + String(currentSpeed) +
                ",\"speedSource\":\"" + speedSource + "\"" +
                ",\"gpsFresh\":" + String(gpsFresh ? 1 : 0) +
                ",\"spdLimit\":" + String(speedLimitKmh) +
                ",\"overspeed\":" + String(isOverspeed ? 1 : 0) +
                ",\"theme\":" + String(themeIdx) +
                ",\"muted\":" + String(buzzerMuted ? 1 : 0) +
                ",\"mode\":" + String(uiMode) +
                ",\"crash\":" + String(crashAlert ? 1 : 0) +
                ",\"crashState\":" + String((int)crashState) +
                ",\"crashSec\":" + String(crashCountdownSec) +
                ",\"odo\":" + String(odoKm, 1) +
                ",\"tripA\":" + String(tripAKm, 1) +
                ",\"tripB\":" + String(tripBKm, 1) +
                ",\"maxSpd\":" + String(maxTripSpeed) +
                ",\"avgSpd\":" + String(getAvgTripSpeed()) +
                ",\"rideSec\":" + String((unsigned long)(rideMovingMs / 1000UL)) +
                ",\"dte\":" + String(dteKm) +
                ",\"maxL\":" + String((int)roundf(maxLeanLeftDeg)) +
                ",\"maxR\":" + String((int)roundf(maxLeanRightDeg)) +
                ",\"slope\":" + String(slopePct) +
                ",\"score\":" + String(ridingScore) +
                ",\"svcKm\":" + String(getServiceDueKm()) +
                ",\"minBatt\":" + minVJson +
                ",\"battWeak\":" + String(battWeak ? 1 : 0) +
                ",\"unit\":\"" + String(useMph ? "MPH" : "KMH") + "\"" +
                ",\"autoNight\":" + String(autoNightTheme ? 1 : 0) + "}";
  pTelemChar->setValue(json.c_str());
  pTelemChar->notify();
}

void setupBle() {
  BLEDevice::init("VisteonCluster");
  BLEServer *pServer = BLEDevice::createServer();
  pServer->setCallbacks(new ClusterServerCallbacks());
  BLEService *pService = pServer->createService(SERVICE_UUID);

  BLECharacteristic *pNavChar = pService->createCharacteristic(
    NAV_CHAR_UUID,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  pNavChar->setCallbacks(new NavCharCallbacks());

  pTelemChar = pService->createCharacteristic(
    TELEM_CHAR_UUID,
    BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY
  );
  pTelemChar->addDescriptor(new BLE2902());

  pService->start();
  BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  BLEDevice::startAdvertising();
}

void setup() {
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
#if CHARGER_SENSE_PIN >= 0
  pinMode(CHARGER_SENSE_PIN, INPUT_PULLDOWN);
#endif
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);

  tft.init();
  tft.setRotation(1);
  tft.fillScreen(TFT_BLACK);

  prefs.begin("cluster", true);
  uint8_t savedTheme = prefs.getUChar("theme", 0);
  phoneGpsSpeedMode = prefs.getBool("gpsSpeed", false);
  speedLimitKmh = prefs.getInt("spdLimit", 80);
  odoKm = prefs.getDouble("odoKm", 0.0);
  lastSavedOdoKm = odoKm;
  tripAKm = prefs.getFloat("tripAKm", 0.0f);
  tripBKm = prefs.getFloat("tripBKm", 0.0f);
  nextServiceOdoKm = prefs.getDouble("svcOdo", odoKm + 1000.0);
  estFullRangeKm = prefs.getFloat("fullRange", 250.0f);
  useMph = prefs.getBool("useMph", false);
  autoNightTheme = prefs.getBool("autoNight", true);
  dayThemeIdx = prefs.getUChar("dayTheme", savedTheme < 3 ? savedTheme : 0);
  prefs.end();
  lastTripTickMs = millis();
  applyTheme(savedTheme, false);

  triggerBeep(100);
  showSplash(SPLASH_MS);
  digitalWrite(BUZZER_PIN, LOW);
  buzzerOffMs = 0;
  tft.fillScreen(TFT_BLACK);

  Wire.begin(MPU_SDA, MPU_SCL);
  Wire.setClock(400000);

  if (probeAndWakeMpu(0x68)) {
    mpuAddr = 0x68;
    mpuReady = true;
  } else if (probeAndWakeMpu(0x69)) {
    mpuAddr = 0x69;
    mpuReady = true;
  }

  if (mpuReady) {
    mpuConfigure();
    delay(100);
    calibrateIMU();
  }

  setupBle();
  triggerBeep(100);
  runStartupSweep();

  xTaskCreatePinnedToCore(imuTask, "imu", 4096, nullptr, 2, nullptr, 1);
}

void loop() {
  unsigned long now = millis();

  if (otaModeActive) {
    otaServer.handleClient();
    if (digitalRead(BUTTON_PIN) == LOW) {
      delay(60);
      if (digitalRead(BUTTON_PIN) == LOW) {
        ESP.restart();
      }
    }
    return;
  }

  if (buzzerOffMs > 0 && now >= buzzerOffMs) {
    digitalWrite(BUZZER_PIN, LOW);
    buzzerOffMs = 0;
  }

  if (hasPendingNavPayload) {
    String rxCopy;
    portENTER_CRITICAL(&bleMux);
    if (hasPendingNavPayload) {
      rxCopy = pendingNavPayload;
      hasPendingNavPayload = false;
    }
    portEXIT_CRITICAL(&bleMux);
    if (rxCopy.length() > 0) {
      parseNavigationPayload(rxCopy);
    }
  }

  if (pendingOtaStart) {
    pendingOtaStart = false;
    enterOtaMode();
    return;
  }

  if (pendingTheme >= 0) {
    int t = pendingTheme;
    pendingTheme = -1;
    uint8_t nextT = (uint8_t)(t % THEME_COUNT);
    if (nextT != 3) {
      dayThemeIdx = nextT;
      prefs.begin("cluster", false);
      prefs.putUChar("dayTheme", dayThemeIdx);
      prefs.end();
    }
    applyTheme(nextT);
    triggerBeep(60);
  }

  if (pendingAutoNight >= 0) {
    autoNightTheme = (pendingAutoNight == 1);
    pendingAutoNight = -1;
    prefs.begin("cluster", false);
    prefs.putBool("autoNight", autoNightTheme);
    prefs.end();
    triggerBeep(50);
  }

  if (pendingClockHour >= 0) {
    int hh = pendingClockHour;
    pendingClockHour = -1;
    if (autoNightTheme) {
      bool isNight = (hh >= 19 || hh < 6);
      uint8_t targetTheme = isNight ? 3 : dayThemeIdx;
      if (themeIdx != targetTheme) {
        applyTheme(targetTheme, false);
      }
    }
  }

  if (pendingUnitMph >= 0) {
    bool nextMph = (pendingUnitMph == 1);
    pendingUnitMph = -1;
    if (useMph != nextMph) {
      useMph = nextMph;
      prefs.begin("cluster", false);
      prefs.putBool("useMph", useMph);
      prefs.end();
      staticUiDrawn = false;
    }
    triggerBeep(50);
  }

  if (pendingBuzzer >= 0) {
    int b = pendingBuzzer;
    pendingBuzzer = -1;
    buzzerMuted = (b == 0);
    if (buzzerMuted) {
      digitalWrite(BUZZER_PIN, LOW);
      buzzerOffMs = 0;
    } else {
      triggerBeep(60);
    }
  }

  if (pendingMode >= 0) {
    int m = pendingMode;
    pendingMode = -1;
    uiMode = (uint8_t)(m % 3);
    staticUiDrawn = false;
    triggerBeep(50);
  }

  if (pendingTripResetA) {
    pendingTripResetA = false;
    tripAKm = 0.0f;
    rideMovingMs = 0;
    maxTripSpeed = 0;
    ridingScore = 100;
    saveOdoAndTrips();
    triggerBeep(60);
  }

  if (pendingTripResetB) {
    pendingTripResetB = false;
    tripBKm = 0.0f;
    saveOdoAndTrips();
    triggerBeep(60);
  }

  if (pendingLeanReset) {
    pendingLeanReset = false;
    maxLeanLeftDeg = 0.0f;
    maxLeanRightDeg = 0.0f;
    triggerBeep(60);
  }

  if (pendingSvcReset) {
    pendingSvcReset = false;
    nextServiceOdoKm = odoKm + 1000.0;
    saveOdoAndTrips();
    triggerBeep(60);
  }

  if (pendingTankRangeKm > 0) {
    estFullRangeKm = (float)pendingTankRangeKm;
    pendingTankRangeKm = -1;
    prefs.begin("cluster", false);
    prefs.putFloat("fullRange", estFullRangeKm);
    prefs.end();
    triggerBeep(60);
  }

  if (lastTripTickMs == 0) lastTripTickMs = now;
  if (now - lastTripTickMs >= 100) {
    unsigned long dtMs = now - lastTripTickMs;
    lastTripTickMs = now;
    int spd = currentSpeed;
    if (spd >= 2) {
      double deltaKm = ((double)spd / 3600000.0) * (double)dtMs;
      odoKm += deltaKm;
      tripAKm += (float)deltaKm;
      tripBKm += (float)deltaKm;
      rideMovingMs += dtMs;
      if (spd > maxTripSpeed) maxTripSpeed = spd;
      stopIdleStartMs = 0;
      if (odoKm - lastSavedOdoKm >= 1.0) {
        saveOdoAndTrips();
      }
    } else {
      if (stopIdleStartMs == 0) stopIdleStartMs = now;
      if ((now - stopIdleStartMs >= 5000) && (odoKm - lastSavedOdoKm >= 0.05)) {
        saveOdoAndTrips();
      }
    }
  }

  if (pendingSpeedLimit >= 0) {
    speedLimitKmh = pendingSpeedLimit;
    pendingSpeedLimit = -1;
    prefs.begin("cluster", false);
    prefs.putInt("spdLimit", speedLimitKmh);
    prefs.end();
    prevOverspeed = false;
    triggerBeep(60);
  }

  if (pendingVerifyBeep) {
    pendingVerifyBeep = false;
    triggerBeep(80);
  }

  if (prevCrashStateLoop == CRASH_VERIFY && crashState == CRASH_NONE) {
    navDirty = true;
    staticUiDrawn = false;
  }
  prevCrashStateLoop = crashState;

  if (pendingCrashAck) {
    pendingCrashAck = false;
    resetCrashState();
    triggerBeep(60);
  }

  if (pendingCrashTest) {
    pendingCrashTest = false;
    startCrashCountdown();
    triggerBeep(200);
  }

  if (crashState == CRASH_COUNTDOWN) {
    long elapsedMs = (now >= crashCountdownStartMs) ? (long)(now - crashCountdownStartMs) : 0L;
    long remMs = (long)CRASH_COUNTDOWN_MS - elapsedMs;
    if (remMs <= 0) {
      portENTER_CRITICAL(&crashMux);
      crashState = CRASH_SOS;
      crashCountdownSec = 0;
      portEXIT_CRITICAL(&crashMux);
      staticUiDrawn = false;
      triggerBeep(500);
    } else {
      crashCountdownSec = constrain((int)((remMs + 999) / 1000), 1, 15);
      if (now - lastCrashBeepMs >= 1000) {
        lastCrashBeepMs = now;
        triggerBeep(180);
      }
    }
  }

  bool bannerVisible = (now < alertBannerUntilMs && activeAlertBanner.length() > 0);
  if (prevAlertBannerVisible && !bannerVisible) {
    activeAlertBanner = "";
    navDirty = true;
  }
  prevAlertBannerVisible = bannerVisible;

  if (!crashAlert && speedLimitKmh > 0 && currentSpeed > speedLimitKmh) {
    if (now - lastOverspeedBeepMs >= OVERSPEED_CHIRP_MS) {
      lastOverspeedBeepMs = now;
      triggerBeep(90);
    }
  }

  handleButton();
  drawSpeedSourceIndicator();

  if (now - lastSensorMs >= 40) {
    lastSensorMs = now;
    updateSensors();
  }

  if (pendingSplash) {
    pendingSplash = false;
    if (!crashAlert) {
      triggerBeep(100);
      showSplash(2000);
      staticUiDrawn = false;
      prevCharging = !charging;
    }
  }

  bool popupVisible = (now < popupUntilMs && popupTitle.length() > 0);
  if (prevPopupVisible && !popupVisible) {
    popupTitle = "";
    popupBody = "";
    popupDrawn = false;
    staticUiDrawn = false;
  }
  prevPopupVisible = popupVisible;

  if (now - lastUiMs >= 25) {
    lastUiMs = now;
    if (crashAlert) {
      renderCrashAlert();
    } else if (popupVisible) {
      if (!popupDrawn) {
        tft.fillRoundRect(76, 98, 328, 124, 14, T->panel);
        tft.drawRoundRect(76, 98, 328, 124, 14, T->primary);
        tft.drawRoundRect(78, 100, 324, 120, 12, T->dim);
        tft.setTextDatum(MC_DATUM);
        tft.setTextColor(T->primary, T->panel);
        tft.drawString(popupTitle.substring(0, 22), 240, 134, 4);
        tft.setTextColor(TFT_WHITE, T->panel);
        tft.drawString(popupBody.substring(0, 26), 240, 182, 2);
        popupDrawn = true;
      }
    } else if (uiMode == 0) {
      updateBikeMode();
    } else if (uiMode == 1) {
      updateMapMode();
    } else {
      updateInsightsMode();
    }
  }

  static int lastSentLean = 999;
  static int lastSentPitch = 999;
  static int lastSentSpeed = -1;
  static bool lastSentCrash = false;
  static uint8_t lastSentCrashState = 0;
  static int lastSentCrashSec = 0;
  int curLeanInt = (int)round(leanAngle);
  int curPitchInt = (int)round(pitchAngle);
  bool fastChanged = bleConnected && (
    abs(curLeanInt - lastSentLean) >= 2 ||
    abs(curPitchInt - lastSentPitch) >= 2 ||
    currentSpeed != lastSentSpeed ||
    crashAlert != lastSentCrash ||
    crashState != lastSentCrashState ||
    crashCountdownSec != lastSentCrashSec
  );
  if ((now - lastBleMs >= 1000) || (fastChanged && now - lastBleMs >= 80)) {
    lastBleMs = now;
    lastSentLean = curLeanInt;
    lastSentPitch = curPitchInt;
    lastSentSpeed = currentSpeed;
    lastSentCrash = crashAlert;
    lastSentCrashState = crashState;
    lastSentCrashSec = crashCountdownSec;
    sendBleTelemetry();
  }
}