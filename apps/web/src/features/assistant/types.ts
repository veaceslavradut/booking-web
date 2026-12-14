import type { AskAssistantMutation } from '../../gql/graphql';

export type AssistantAnswer = AskAssistantMutation['askAssistant'];
export type Interpretation = AssistantAnswer['interpretation'];
export type Suggestion = AssistantAnswer['suggestions'][number];
