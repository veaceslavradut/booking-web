import { describe, expect, it, vi } from 'vitest';
import type { AssistantResponseDto } from '../clients/bookingApi/client.js';
import { assistantDto, httpFailure, stubBookingApi } from '../testing/bookingApiStub.js';
import {
  createAssistantService,
  MAX_MESSAGE_LENGTH,
  toAssistantAnswer,
} from './assistantService.js';
import { InvalidInputError } from './errors.js';

/** What booking-api really sends for an incomplete request: OpenAPI claims these are required. */
const unknownParts = {
  serviceId: null,
  serviceName: null,
  staffId: null,
  staffName: null,
  date: null,
  earliest: null,
  latest: null,
} as unknown as AssistantResponseDto['interpretation'];

describe('assistant service', () => {
  it('sends the trimmed message and time zone and maps the answer', async () => {
    const askAssistant = vi.fn(() => Promise.resolve(assistantDto()));
    const assistant = createAssistantService(stubBookingApi({ askAssistant }));

    const answer = await assistant.ask({
      message: '  Haircut on Friday after 6pm with Anna ',
      timeZone: 'Europe/Chisinau',
    });

    expect(askAssistant).toHaveBeenCalledWith({
      message: 'Haircut on Friday after 6pm with Anna',
      timeZone: 'Europe/Chisinau',
    });
    expect(answer).toEqual({
      interpretedBy: 'RULES',
      interpretation: {
        service: { id: '1', name: 'Haircut' },
        staff: { id: '1', fullName: 'Anna Novak' },
        date: '2026-12-18',
        earliest: '18:00',
        latest: '20:00',
      },
      message: 'Here are the first free slots that match your request.',
      suggestions: [
        {
          serviceId: '1',
          staff: { id: '1', fullName: 'Anna Novak' },
          start: '2026-12-18T18:00:00+02:00',
          end: '2026-12-18T18:45:00+02:00',
        },
      ],
    });
  });

  it('leaves the time zone out when none is given', async () => {
    const askAssistant = vi.fn(() => Promise.resolve(assistantDto()));
    const assistant = createAssistantService(stubBookingApi({ askAssistant }));

    await assistant.ask({ message: 'Haircut tomorrow', timeZone: null });

    expect(askAssistant).toHaveBeenCalledWith({ message: 'Haircut tomorrow' });
  });

  it.each([
    ['blank', '   ', 'must not be blank'],
    ['too long', 'a'.repeat(MAX_MESSAGE_LENGTH + 1), 'must be at most 500 characters'],
  ])('rejects a %s message before calling booking-api', async (_case, message, error) => {
    const askAssistant = vi.fn();
    const assistant = createAssistantService(stubBookingApi({ askAssistant }));

    const failure = assistant.ask({ message });

    await expect(failure).rejects.toBeInstanceOf(InvalidInputError);
    await expect(failure).rejects.toMatchObject({ fieldErrors: { message: error } });
    expect(askAssistant).not.toHaveBeenCalled();
  });

  it('accepts a message of exactly the maximum length', async () => {
    const askAssistant = vi.fn(() => Promise.resolve(assistantDto()));
    const assistant = createAssistantService(stubBookingApi({ askAssistant }));

    await assistant.ask({ message: 'a'.repeat(MAX_MESSAGE_LENGTH) });

    expect(askAssistant).toHaveBeenCalledOnce();
  });

  it('rejects an empty time zone', async () => {
    const assistant = createAssistantService(stubBookingApi());

    await expect(assistant.ask({ message: 'Haircut', timeZone: '' })).rejects.toMatchObject({
      fieldErrors: { timeZone: expect.any(String) as string },
    });
  });

  it('passes booking-api errors through, e.g. the rate limit', async () => {
    const limited = httpFailure(429, 'Too many assistant requests');
    const assistant = createAssistantService(
      stubBookingApi({ askAssistant: () => Promise.reject(limited) }),
    );

    await expect(assistant.ask({ message: 'Haircut' })).rejects.toBe(limited);
  });
});

describe('toAssistantAnswer', () => {
  it('maps the parts booking-api could not match to null', () => {
    const answer = toAssistantAnswer(
      assistantDto({
        interpretedBy: 'ai',
        interpretation: unknownParts,
        message: 'Which service would you like? We offer: Haircut, Beard trim',
        suggestions: [],
      }),
    );

    expect(answer).toEqual({
      interpretedBy: 'AI',
      interpretation: { service: null, staff: null, date: null, earliest: null, latest: null },
      message: 'Which service would you like? We offer: Haircut, Beard trim',
      suggestions: [],
    });
  });

  it('keeps a matched service when no staff member was asked for', () => {
    const answer = toAssistantAnswer(
      assistantDto({
        interpretation: { ...unknownParts, serviceId: 2, serviceName: 'Beard trim' },
      }),
    );

    expect(answer.interpretation).toEqual({
      service: { id: '2', name: 'Beard trim' },
      staff: null,
      date: null,
      earliest: null,
      latest: null,
    });
  });

  it('treats any interpreter other than "ai" as the rule-based parser', () => {
    expect(toAssistantAnswer(assistantDto({ interpretedBy: 'AI' })).interpretedBy).toBe('AI');
    expect(toAssistantAnswer(assistantDto({ interpretedBy: 'regex' })).interpretedBy).toBe('RULES');
  });
});
