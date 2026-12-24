import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(16));
describe('condition', () => everyPartWorn(16));
describe('configuration', () => everyPreset(16));
