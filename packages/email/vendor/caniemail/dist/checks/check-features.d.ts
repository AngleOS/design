import { type Position } from '../features.js';
import { type BaseCheckArgs } from './check-base.js';
interface CheckFeaturesArgs extends BaseCheckArgs {
    titles: string | string[];
    position?: Position;
}
export declare const checkFeatures: ({ clients, issues, titles, position }: CheckFeaturesArgs) => void;
export {};
