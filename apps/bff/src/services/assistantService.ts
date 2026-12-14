import type { AssistantResponseDto, BookingApi } from '../clients/bookingApi/client.js';
import { InvalidInputError } from './errors.js';
import { formatLocalTime, validateTimeZone } from './mappers.js';
import type { AssistantAnswerModel } from './models.js';

export interface AssistantService {
  /** Free slots for a plain-English request, read in the business time zone. */
  ask(args: {
    message: string;
    timeZone?: string | null | undefined;
  }): Promise<AssistantAnswerModel>;
}

/** booking-api's limit for AssistantRequest.message. */
export const MAX_MESSAGE_LENGTH = 500;

type InterpretationDto = AssistantResponseDto['interpretation'];

/**
 * OpenAPI marks every interpretation field as required, but booking-api sends null for what the
 * request did not say or what is not in the catalog.
 */
type LooseInterpretation = { [K in keyof InterpretationDto]?: InterpretationDto[K] | null };

function validateMessage(message: string): string {
  const trimmed = message.trim();
  if (trimmed.length === 0) {
    throw new InvalidInputError('Invalid request', { message: 'must not be blank' });
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new InvalidInputError('Invalid request', {
      message: `must be at most ${MAX_MESSAGE_LENGTH} characters`,
    });
  }
  return trimmed;
}

export function toAssistantAnswer(dto: AssistantResponseDto): AssistantAnswerModel {
  const interpretation: LooseInterpretation = dto.interpretation;
  const { serviceId, serviceName, staffId, staffName, date, earliest, latest } = interpretation;
  return {
    interpretedBy: dto.interpretedBy.toLowerCase() === 'ai' ? 'AI' : 'RULES',
    interpretation: {
      service:
        serviceId != null && serviceName != null
          ? { id: String(serviceId), name: serviceName }
          : null,
      staff:
        staffId != null && staffName != null ? { id: String(staffId), fullName: staffName } : null,
      date: date ?? null,
      earliest: earliest != null ? formatLocalTime(earliest) : null,
      latest: latest != null ? formatLocalTime(latest) : null,
    },
    message: dto.message,
    suggestions: dto.suggestions.map((suggestion) => ({
      serviceId: String(suggestion.serviceId),
      staff: { id: String(suggestion.staffId), fullName: suggestion.staffName },
      start: suggestion.start,
      end: suggestion.end,
    })),
  };
}

export function createAssistantService(api: BookingApi): AssistantService {
  return {
    async ask({ message, timeZone }) {
      const text = validateMessage(message);
      validateTimeZone(timeZone);
      return toAssistantAnswer(
        await api.askAssistant({ message: text, ...(timeZone ? { timeZone } : {}) }),
      );
    },
  };
}
