import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(3));
describe('condition', () => everyPartWorn(3));
describe('configuration', () => everyPreset(3));
