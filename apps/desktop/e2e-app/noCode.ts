/**
 * In the app the page may not make code of text, and Zod notices. A test may, but only while it speaks to the page,
 * so what it brings along has to be told. Before anything else: each schema asks when it is made.
 */
import { config } from 'zod';

config({ jitless: true });
