import type { EmailClient } from '../clients.js';
import type { FeatureIssues, Position } from '../features.js';
export interface BaseCheckArgs {
    clients: EmailClient[];
    issues: FeatureIssues;
}
export declare const adjustPosition: (position: Position | undefined, offset?: {
    line: number;
    column: number;
}) => Position | undefined;
