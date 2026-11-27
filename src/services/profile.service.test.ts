import { describe, expect, it, jest } from '@jest/globals';

import { toSignupDto } from './profile.service';

// Keep the network, the auth store and Amplify out of these tests.
jest.mock('@/services/http.service', () => ({ __esModule: true, default: {} }));
jest.mock('@/services/auth.service', () => ({ __esModule: true, default: {} }));

describe('toSignupDto', () => {
  it('maps a full form to the API body', () => {
    expect(
      toSignupDto({
        name: ' Ana Souza ',
        email: ' ana@example.com ',
        phone: '61998887733',
        whatsapp: true,
        dob: '01011990',
        gender: 'F',
      }),
    ).toEqual({
      name: 'Ana Souza',
      email: 'ana@example.com',
      phone: '61998887733',
      isWhatsapp: true,
      dob: '1990-01-01',
      gender: 'F',
    });
  });

  it('leaves out empty optional fields', () => {
    expect(
      toSignupDto({
        name: 'Ana',
        email: 'ana@example.com',
        phone: '',
        whatsapp: true,
        dob: '',
        gender: '',
      }),
    ).toEqual({ name: 'Ana', email: 'ana@example.com' });
  });

  it('sends isWhatsapp false when there is a phone but no WhatsApp', () => {
    expect(
      toSignupDto({
        name: 'Ana',
        email: 'ana@example.com',
        phone: '61998887733',
      }),
    ).toMatchObject({ phone: '61998887733', isWhatsapp: false });
  });

  it('leaves out a birth date that does not exist', () => {
    expect(
      toSignupDto({ name: 'Ana', email: 'ana@example.com', dob: '31022000' }),
    ).not.toHaveProperty('dob');
  });
});
