const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Shortens CMake staging & object file paths on Windows to avoid Ninja's
 * 260-character MAX_PATH error on React Native New Architecture codegen builds.
 */
const withWindowsCmakePath = (config) => {
  return withAppBuildGradle(config, (modConfig) => {
    if (process.platform !== 'win32') {
      return modConfig;
    }

    let contents = modConfig.modResults.contents;

    if (!contents.includes('CMAKE_OBJECT_PATH_MAX')) {
      contents = contents.replace(
        'buildConfigField "String", "REACT_NATIVE_RELEASE_LEVEL"',
        `externalNativeBuild {
            cmake {
                arguments "-DCMAKE_OBJECT_PATH_MAX=200"
            }
        }

        buildConfigField "String", "REACT_NATIVE_RELEASE_LEVEL"`
      );
    }

    if (!contents.includes('buildStagingDirectory')) {
      contents = contents.replace(
        '    packagingOptions {',
        `    externalNativeBuild {
        cmake {
            buildStagingDirectory file("C:/visteon_cxx")
        }
    }
    packagingOptions {`
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });
};

module.exports = withWindowsCmakePath;
