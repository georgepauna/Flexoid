import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(2));
describe('condition', () => everyPartWorn(2));
describe('configuration', () => everyPreset(2));
