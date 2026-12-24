import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(9));
describe('condition', () => everyPartWorn(9));
describe('configuration', () => everyPreset(9));
