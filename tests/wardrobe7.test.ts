import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(7));
describe('condition', () => everyPartWorn(7));
describe('configuration', () => everyPreset(7));
