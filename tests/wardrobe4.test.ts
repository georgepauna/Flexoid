import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(4));
describe('condition', () => everyPartWorn(4));
describe('configuration', () => everyPreset(4));
