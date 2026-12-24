import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(5));
describe('condition', () => everyPartWorn(5));
describe('configuration', () => everyPreset(5));
