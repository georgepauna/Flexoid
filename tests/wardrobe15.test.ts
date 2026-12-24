import { describe } from 'vitest';
import { everyPart, everyPartWorn, everyPreset } from './wardrobekit';

describe('catalogue', () => everyPart(15));
describe('condition', () => everyPartWorn(15));
describe('configuration', () => everyPreset(15));
