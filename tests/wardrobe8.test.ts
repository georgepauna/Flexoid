import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(8));
describe('condition', () => everyPartWorn(8));
describe('configuration', () => everyPreset(8));
