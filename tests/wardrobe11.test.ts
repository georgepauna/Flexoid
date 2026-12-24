import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(11));
describe('condition', () => everyPartWorn(11));
describe('configuration', () => everyPreset(11));
