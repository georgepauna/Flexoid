import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(12));
describe('condition', () => everyPartWorn(12));
describe('configuration', () => everyPreset(12));
