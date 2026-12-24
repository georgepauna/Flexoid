import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(14));
describe('condition', () => everyPartWorn(14));
describe('configuration', () => everyPreset(14));
