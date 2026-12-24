import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(10));
describe('condition', () => everyPartWorn(10));
describe('configuration', () => everyPreset(10));
