import { describe, expect, it } from 'vitest';
import { answerRequest, parseIntent } from './assistant';
import { dayOf, timeOf } from './calendar';
import type { DemoState } from './model';
import { createDemoState } from './seed';

// TZ=UTC in tests. 15 Dec 2026 is a Tuesday; 18 Dec is a Friday.
const NOW = new Date('2026-12-15T08:00:00Z');
const TODAY = '2026-12-15';

function emptySalon(): DemoState {
  return { ...createDemoState(NOW), bookings: [] };
}

describe('parseIntent', () => {
  const state = emptySalon();
  const parse = (text: string, today = TODAY) => parseIntent(text, state, today);

  it('reads service, staff, day and time from a typical request', () => {
    const intent = parse('Haircut on Friday after 6pm with Anna');

    expect(intent.service?.name).toBe('Haircut');
    expect(intent.staff?.fullName).toBe('Anna Novak');
    expect(intent.date).toBe('2026-12-18');
    expect(intent.earliest).toBe('18:00');
    expect(intent.latest).toBeNull();
  });

  it('prefers the longest service name that matches', () => {
    expect(parse('kids haircut for my son').service?.name).toBe('Kids haircut');
    expect(parse('a haircut please').service?.name).toBe('Haircut');
  });

  it('matches whole words only and ignores inactive services', () => {
    expect(parse('haircuts are great').service).toBeNull();
    expect(parse('hot towel shave').service).toBeNull();
  });

  it('finds staff by full name or first name', () => {
    expect(parse('beard trim with Mark Ellis').staff?.id).toBe('2');
    expect(parse('manicure with sofia').staff?.id).toBe('3');
    expect(parse('manicure with olga').staff).toBeNull(); // inactive
  });

  it.each([
    ['in the morning', null, '12:00'],
    ['in the afternoon', '12:00', '17:00'],
    ['in the evening', '17:00', null],
    ['tonight', '17:00', null],
  ])('turns "%s" into a time window', (phrase, earliest, latest) => {
    const intent = parse(`Haircut ${phrase}`);
    expect([intent.earliest, intent.latest]).toEqual([earliest, latest]);
  });

  it('does not take a greeting for a time of day', () => {
    const intent = parse('Good morning, I need a haircut');
    expect([intent.earliest, intent.latest]).toEqual([null, null]);
  });

  it('prefers explicit times over a part of the day', () => {
    const intent = parse('Haircut in the morning before 11');
    expect([intent.earliest, intent.latest]).toEqual([null, '11:00']);
  });

  it.each([
    ['after 5', '17:00', null],
    ['after 7', '19:00', null],
    ['after 8', '08:00', null],
    ['after 10', '10:00', null],
    ['after 6pm', '18:00', null],
    ['after 12am', '00:00', null],
    ['after 5:30pm', '17:30', null],
    ['at 3', '15:00', null],
    ['before 3pm', null, '15:00'],
    ['until 11am', null, '11:00'],
    ['after 99, maybe after 5pm', '17:00', null],
  ])('reads "%s"', (phrase, earliest, latest) => {
    const intent = parse(`Haircut ${phrase}`);
    expect([intent.earliest, intent.latest]).toEqual([earliest, latest]);
  });

  it.each([
    ['today', '2026-12-15'],
    ['tonight', '2026-12-15'],
    ['tomorrow', '2026-12-16'],
    ['the day after tomorrow', '2026-12-17'],
    ['on 2026-12-24', '2026-12-24'],
    ['on 2026-02-30', null],
    ['on Tuesday', '2026-12-15'],
    ['on tue', '2026-12-15'],
    ['next Tuesday', '2026-12-22'],
    ['on Monday', '2026-12-21'],
    ['next Friday', '2026-12-18'],
    ['some day', null],
  ])('reads the day from "%s"', (phrase, date) => {
    expect(parse(`Haircut ${phrase}`).date).toBe(date);
  });

  it('counts today for a weekday unless the request says "next"', () => {
    const friday = '2026-12-18';
    expect(parse('Haircut on Friday', friday).date).toBe('2026-12-18');
    expect(parse('Haircut next Friday', friday).date).toBe('2026-12-25');
  });
});

describe('answerRequest', () => {
  it('asks for a service when none is recognised', () => {
    const answer = answerRequest(emptySalon(), 'Something nice on Friday', NOW);

    expect(answer.message).toBe(
      'Which service would you like? We offer: Haircut, Beard trim, Hair coloring, Kids haircut, Blow-dry & styling, Manicure',
    );
    expect(answer.suggestions).toEqual([]);
    expect(answer.interpretedBy).toBe('RULES');
    expect(answer.interpretation.date).toBe('2026-12-18');
  });

  it('says who provides the service when the chosen staff member does not', () => {
    const answer = answerRequest(emptySalon(), 'Manicure with Anna', NOW);

    expect(answer.message).toBe(
      'Anna Novak does not provide Manicure. It is provided by: Sofia Marin',
    );
    expect(answer.suggestions).toEqual([]);
  });

  it('refuses days outside the bookable range', () => {
    const answer = answerRequest(emptySalon(), 'Haircut on 2027-06-01', NOW);

    expect(answer.message).toBe('We can book from 2026-12-15 to 2027-03-15.');
    expect(answer.suggestions).toEqual([]);
  });

  it('suggests free times of the requested staff member, day and window', () => {
    const answer = answerRequest(emptySalon(), 'Haircut on Friday after 6pm with Anna', NOW);

    expect(answer.message).toBe('Here are the first free slots that match your request.');
    expect(answer.interpretation).toEqual({
      service: { id: '1', name: 'Haircut' },
      staff: { id: '1', fullName: 'Anna Novak' },
      date: '2026-12-18',
      earliest: '18:00',
      latest: null,
    });
    // Anna works until 20:00 on Fridays, so the last 45-minute haircut starts at 19:15.
    expect(answer.suggestions.map((slot) => timeOf(new Date(slot.start)))).toEqual([
      '18:00',
      '18:15',
      '18:30',
      '18:45',
      '19:00',
      '19:15',
    ]);
    for (const slot of answer.suggestions) {
      expect(slot).toMatchObject({ serviceId: '1', staff: { id: '1', fullName: 'Anna Novak' } });
      expect(dayOf(new Date(slot.start))).toBe('2026-12-18');
    }
  });

  it('leaves out times taken by other bookings', () => {
    const state = emptySalon();
    state.bookings.push({
      id: '500',
      customerId: '20',
      serviceId: '1',
      staffId: '1',
      start: '2026-12-18T18:00:00.000Z',
      end: '2026-12-18T18:45:00.000Z',
      price: '30.00',
      currency: 'EUR',
      status: 'CONFIRMED',
      paymentDeadline: null,
      createdAt: '2026-12-14T08:00:00.000Z',
    });
    const answer = answerRequest(state, 'Haircut on Friday after 6pm with Anna', NOW);

    expect(answer.suggestions.map((slot) => timeOf(new Date(slot.start)))).toEqual([
      '18:45',
      '19:00',
      '19:15',
    ]);
  });

  it('suggests at most 10 slots, in order, within the time window', () => {
    const answer = answerRequest(emptySalon(), 'Haircut with Anna in the afternoon', NOW);

    expect(answer.suggestions).toHaveLength(10);
    const starts = answer.suggestions.map((slot) => Date.parse(slot.start));
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    for (const slot of answer.suggestions) {
      expect(slot.staff.id).toBe('1');
      expect(timeOf(new Date(slot.start)) >= '12:00').toBe(true);
      expect(timeOf(new Date(slot.end)) <= '17:00').toBe(true);
    }
  });

  it('says so when nothing matches', () => {
    // Anna does not work at weekends.
    const answer = answerRequest(emptySalon(), 'Haircut with Anna on Saturday', NOW);

    expect(answer.message).toBe('No free slots match your request. Try another day or time.');
    expect(answer.suggestions).toEqual([]);
  });
});
