import { NavCommand } from '../types/cluster';

export const DEMO_INTERVAL_MS = 4000;

export const SAMPLE_MAP_POINTS = [
  { x: 40, y: 210 },
  { x: 85, y: 175 },
  { x: 135, y: 140 },
  { x: 175, y: 95 },
  { x: 215, y: 65 },
];

export const DEMO_ROUTE_STEPS: NavCommand[] = [
  {
    direction: 'STRAIGHT',
    distance: '500m',
    street: 'Haldia Link Rd',
    speed: 42,
    points: [
      { x: 38, y: 222 },
      { x: 64, y: 192 },
      { x: 94, y: 162 },
      { x: 132, y: 136 },
      { x: 174, y: 102 },
      { x: 218, y: 68 },
    ],
  },
  {
    direction: 'LEFT',
    distance: '200m',
    street: 'Durgachak More',
    speed: 28,
    points: [
      { x: 64, y: 192 },
      { x: 94, y: 162 },
      { x: 132, y: 136 },
      { x: 174, y: 102 },
      { x: 218, y: 68 },
    ],
  },
  {
    direction: 'STRAIGHT',
    distance: '350m',
    street: 'NH116 Highway',
    speed: 56,
    points: [
      { x: 94, y: 162 },
      { x: 132, y: 136 },
      { x: 174, y: 102 },
      { x: 218, y: 68 },
    ],
  },
  {
    direction: 'RIGHT',
    distance: '100m',
    street: 'City Centre Rd',
    speed: 24,
    points: [
      { x: 132, y: 136 },
      { x: 174, y: 102 },
      { x: 218, y: 68 },
    ],
  },
  {
    direction: 'LEFT',
    distance: '40m',
    street: 'Visteon Campus',
    speed: 14,
    points: [
      { x: 174, y: 102 },
      { x: 218, y: 68 },
    ],
  },
  {
    direction: 'ARRIVED',
    distance: '0m',
    street: 'Visteon Office',
    speed: 0,
    points: [
      { x: 212, y: 74 },
      { x: 218, y: 68 },
    ],
  },
];
