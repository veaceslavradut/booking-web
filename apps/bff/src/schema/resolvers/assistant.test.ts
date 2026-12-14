import { describe, expect, it, vi } from 'vitest';
import { assistantDto, httpFailure } from '../../testing/bookingApiStub.js';
import { executeGraphql as execute } from '../../testing/executeGraphql.js';

const ASK = `mutation ($message: String!, $timeZone: String) {
  askAssistant(message: $message, timeZone: $timeZone) {
    interpretedBy
    interpretation {
      service { id name }
      staff { id fullName }
      date
      earliest
      latest
    }
    message
    suggestions { serviceId staff { id fullName } start end }
  }
}`;

describe('assistant resolvers', () => {
  it('returns the interpretation and suggested slots', async () => {
    const askAssistant = vi.fn(() => Promise.resolve(assistantDto({ interpretedBy: 'ai' })));

    const result = await execute({ askAssistant }, ASK, {
      message: 'Haircut on Friday after 6pm with Anna',
      timeZone: 'Europe/Chisinau',
    });

    expect(askAssistant).toHaveBeenCalledWith({
      message: 'Haircut on Friday after 6pm with Anna',
      timeZone: 'Europe/Chisinau',
    });
    expect(result).toEqual({
      data: {
        askAssistant: {
          interpretedBy: 'AI',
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
        },
      },
    });
  });

  it('rejects a blank message with a field error', async () => {
    const askAssistant = vi.fn();

    const result = await execute({ askAssistant }, ASK, { message: ' ' });

    expect(result.errors?.[0]).toMatchObject({
      extensions: { code: 'BAD_USER_INPUT', fieldErrors: { message: 'must not be blank' } },
    });
    expect(askAssistant).not.toHaveBeenCalled();
  });

  it.each([
    [429, 'TOO_MANY_REQUESTS'],
    [401, 'UNAUTHENTICATED'],
  ])('maps HTTP %i from booking-api to %s', async (status, code) => {
    const result = await execute(
      { askAssistant: () => Promise.reject(httpFailure(status, 'Rejected by booking-api')) },
      ASK,
      { message: 'Haircut' },
    );

    expect(result.errors?.[0]?.extensions).toMatchObject({ code });
  });
});
