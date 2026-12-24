import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(13));
describe('condition', () => everyPartWorn(13));
describe('configuration', () => everyPreset(13));
