import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(1));
describe('condition', () => everyPartWorn(1));
describe('configuration', () => everyPreset(1));
