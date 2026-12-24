import { describe } from 'vitest';
import { eachOf } from './animalkit';

describe('each animal', () => eachOf('forest', 'savanna', 'jungle', 'cold'));
