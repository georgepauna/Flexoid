import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(6));
describe('condition', () => everyPartWorn(6));
describe('configuration', () => everyPreset(6));
