import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import ProfileModel from '@/models/profile.model';
import ProfileSummaryModel from '@/models/profile-summary.model';
import AuthService from '@/services/auth.service';
import HttpService, { HttpError } from '@/services/http.service';
import ProfileService, {
  ProfileFormPayload,
  signupFormFor,
  toProfileUpdateDto,
  toSignupDto,
} from './profile.service';

// Keep the network, the stores and Amplify out of these tests.
jest.mock('@/services/session.service', () => ({
  __esModule: true,
  SessionExpiredError: class extends Error {},
  default: { getIdToken: async () => undefined },
}));
jest.mock('@/services/http.service', () => ({
  __esModule: true,
  ...jest.requireActual<object>('@/services/http.service'), // the real HttpError
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
  },
}));
jest.mock('@/services/auth.service', () => ({
  __esModule: true,
  default: { getIdentity: jest.fn(), updateName: jest.fn() },
}));

const mockSignup: {
  form: ProfileFormPayload | null;
  pendingEmail: string | null;
  clear: jest.Mock;
} = { form: null, pendingEmail: null, clear: jest.fn() };
jest.mock('@/stores/signup.store', () => ({
  useSignupStore: { getState: () => mockSignup },
}));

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

describe('profile update', () => {
  const form: ProfileFormPayload = {
    name: ' Ana Souza ',
    email: 'ana@example.com',
    phone: '61998887733',
    whatsapp: true,
    dob: '01011990',
    gender: 'F',
  };
  // what goes over the wire
  const toJson = (data: ProfileFormPayload) =>
    JSON.parse(JSON.stringify(toProfileUpdateDto(data)));

  it('maps the form to the API body without the email', () => {
    expect(toJson(form)).toStrictEqual({
      name: 'Ana Souza',
      phone: '61998887733',
      isWhatsapp: true,
      dob: '1990-01-01',
      gender: 'F',
    });
  });

  it('leaves out a blank phone and birth date', () => {
    expect(
      toJson({ ...form, phone: ' ', whatsapp: false, dob: '', gender: '' }),
    ).toStrictEqual({ name: 'Ana Souza', isWhatsapp: false, gender: '' });
  });

  describe('ProfileService.update', () => {
    const put = jest.mocked(HttpService.put);
    const updateName = jest.mocked(AuthService.updateName);
    const updated: ProfileModel = {
      id: 'u1',
      name: 'Ana Souza',
      email: 'ana@example.com',
      role: 'customer',
      subscriptionStatus: 'not_applied',
    };

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('requests PUT /profile, then updates the Cognito name', async () => {
      put.mockResolvedValueOnce(updated);

      await expect(ProfileService.update(form)).resolves.toBe(updated);
      expect(put).toHaveBeenCalledWith('/profile', toProfileUpdateDto(form));
      expect(put.mock.calls[0][1]).not.toHaveProperty('email');
      expect(updateName).toHaveBeenCalledWith('Ana Souza');
    });

    it('leaves Cognito alone when the API fails', async () => {
      put.mockRejectedValueOnce(new HttpError(500, 'HTTP 500'));

      await expect(ProfileService.update(form)).rejects.toMatchObject({
        status: 500,
      });
      expect(updateName).not.toHaveBeenCalled();
    });

    it('throws when Cognito fails', async () => {
      put.mockResolvedValueOnce(updated);
      updateName.mockRejectedValueOnce(new Error('offline'));

      await expect(ProfileService.update(form)).rejects.toThrow('offline');
    });
  });
});

describe('ProfileService.convert', () => {
  const patch = jest.mocked(HttpService.patch);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requests PATCH /profile/convert with no body and returns the owner', async () => {
    const owner: ProfileModel = {
      id: 'u1',
      name: 'Ana Souza',
      email: 'ana@example.com',
      role: 'owner',
      subscriptionStatus: 'not_applied',
    };
    patch.mockResolvedValueOnce(owner);

    await expect(ProfileService.convert()).resolves.toBe(owner);
    expect(patch).toHaveBeenCalledWith('/profile/convert');
  });

  it('throws when the API fails', async () => {
    patch.mockRejectedValueOnce(new HttpError(500, 'HTTP 500'));

    await expect(ProfileService.convert()).rejects.toMatchObject({
      status: 500,
    });
  });
});

describe('profile email', () => {
  const patch = jest.mocked(HttpService.patch);
  const getIdentity = jest.mocked(AuthService.getIdentity);

  const profile: ProfileModel = {
    id: 'u1',
    name: 'Ana Souza',
    email: 'ana@example.com',
    role: 'customer',
    subscriptionStatus: 'not_applied',
  };
  const changed: ProfileModel = { ...profile, email: 'ana.lima@example.com' };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('ProfileService.updateEmail', () => {
    it('requests PATCH /profile/email with the trimmed email', async () => {
      patch.mockResolvedValueOnce(changed);

      await expect(
        ProfileService.updateEmail(' ana.lima@example.com '),
      ).resolves.toBe(changed);
      expect(patch).toHaveBeenCalledWith('/profile/email', {
        email: 'ana.lima@example.com',
      });
    });

    it('throws when the email is not confirmed on Cognito', async () => {
      patch.mockRejectedValueOnce(
        new HttpError(400, 'HTTP 400', { code: 'EMAIL_NOT_CONFIRMED' }),
      );

      await expect(
        ProfileService.updateEmail('ana.lima@example.com'),
      ).rejects.toMatchObject({ status: 400, code: 'EMAIL_NOT_CONFIRMED' });
    });
  });

  describe('ProfileService.syncEmail', () => {
    it('makes no request when the ID token has the same email', async () => {
      getIdentity.mockResolvedValueOnce({
        name: 'Ana Souza',
        email: ' ANA@example.com ',
      });

      await expect(ProfileService.syncEmail(profile)).resolves.toBeNull();
      expect(patch).not.toHaveBeenCalled();
    });

    it("saves the ID token's email when it differs", async () => {
      getIdentity.mockResolvedValueOnce({
        name: 'Ana Souza',
        email: 'ana.lima@example.com',
      });
      patch.mockResolvedValueOnce(changed);

      await expect(ProfileService.syncEmail(profile)).resolves.toBe(changed);
      expect(patch).toHaveBeenCalledWith('/profile/email', {
        email: 'ana.lima@example.com',
      });
    });

    it('returns null when the token predates a newer change (EMAIL_NOT_CONFIRMED)', async () => {
      getIdentity.mockResolvedValueOnce({
        name: 'Ana Souza',
        email: 'ana.lima@example.com',
      });
      patch.mockRejectedValueOnce(
        new HttpError(400, 'HTTP 400', { code: 'EMAIL_NOT_CONFIRMED' }),
      );

      await expect(ProfileService.syncEmail(profile)).resolves.toBeNull();
    });

    it('throws other errors', async () => {
      getIdentity.mockResolvedValueOnce({
        name: 'Ana Souza',
        email: 'ana.lima@example.com',
      });
      patch.mockRejectedValueOnce(new HttpError(500, 'HTTP 500'));

      await expect(ProfileService.syncEmail(profile)).rejects.toMatchObject({
        status: 500,
      });
    });
  });
});

describe('ProfileService.summary', () => {
  const get = jest.mocked(HttpService.get);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requests GET /profile/summary and returns the counts', async () => {
    const summary: ProfileSummaryModel = {
      places: { total: 3, active: 2, inactive: 1, reviewing: 2 },
      offers: { total: 100, active: 10, inactive: 90 },
    };
    get.mockResolvedValueOnce(summary);

    await expect(ProfileService.summary()).resolves.toBe(summary);
    expect(get).toHaveBeenCalledWith('/profile/summary');
  });

  it('throws when the role has no summary (403)', async () => {
    get.mockRejectedValueOnce(new HttpError(403, 'HTTP 403'));

    await expect(ProfileService.summary()).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe('signupFormFor', () => {
  const identity = { name: 'Ana Souza', email: 'ana@example.com' };
  const stored: ProfileFormPayload = {
    name: 'Ana',
    email: ' Ana@Example.com ',
    phone: '61998887733',
  };

  it('uses the stored form when it has the same email', () => {
    expect(signupFormFor(identity, stored)).toBe(stored);
  });

  it("uses the ID token's name and email when the form is another person's", () => {
    expect(
      signupFormFor(identity, { ...stored, email: 'bia@example.com' }),
    ).toEqual(identity);
  });

  it("uses the ID token's name and email when no form is stored", () => {
    expect(signupFormFor(identity, null)).toEqual(identity);
  });
});

describe('profile creation', () => {
  const get = jest.mocked(HttpService.get);
  const post = jest.mocked(HttpService.post);
  const getIdentity = jest.mocked(AuthService.getIdentity);

  const profile: ProfileModel = {
    id: 'u1',
    name: 'Ana Souza',
    email: 'ana@example.com',
    role: 'customer',
    subscriptionStatus: 'not_applied',
  };
  const storedForm: ProfileFormPayload = {
    name: 'Ana Souza',
    email: 'ANA@example.com',
    phone: '61998887733',
    whatsapp: true,
  };
  const fromIdToken = {
    name: 'Ana Souza',
    email: 'ana@example.com',
    isWhatsapp: false,
  };
  const httpError = (status: number) => new HttpError(status, `HTTP ${status}`);

  beforeEach(() => {
    jest.clearAllMocks();
    mockSignup.form = null;
    mockSignup.pendingEmail = null;
    getIdentity.mockResolvedValue({
      name: 'Ana Souza',
      email: 'ana@example.com',
    });
  });

  describe('ProfileService.create', () => {
    it('creates the profile from the stored form and clears it', async () => {
      mockSignup.form = storedForm;
      post.mockResolvedValueOnce(profile);

      await expect(ProfileService.create()).resolves.toBe(profile);
      expect(post).toHaveBeenCalledWith('/profile', toSignupDto(storedForm));
      expect(mockSignup.clear).toHaveBeenCalled();
    });

    it("creates the profile from the ID token, keeping another person's form", async () => {
      mockSignup.form = { ...storedForm, email: 'bia@example.com' };
      post.mockResolvedValueOnce(profile);

      await ProfileService.create();
      expect(post).toHaveBeenCalledWith('/profile', fromIdToken);
      expect(mockSignup.clear).not.toHaveBeenCalled();
    });

    it('loads the profile when it was created meanwhile (409)', async () => {
      post.mockRejectedValueOnce(httpError(409));
      get.mockResolvedValueOnce(profile);

      await expect(ProfileService.create()).resolves.toBe(profile);
    });

    it('throws other errors and keeps the stored sign-up', async () => {
      mockSignup.form = storedForm;
      post.mockRejectedValueOnce(httpError(500));

      await expect(ProfileService.create()).rejects.toMatchObject({
        status: 500,
      });
      expect(mockSignup.clear).not.toHaveBeenCalled();
    });
  });

  describe('ProfileService.completePendingSignup', () => {
    it('makes no request without a stored sign-up', async () => {
      await expect(ProfileService.completePendingSignup()).resolves.toBeNull();
      expect(getIdentity).not.toHaveBeenCalled();
      expect(post).not.toHaveBeenCalled();
      expect(get).not.toHaveBeenCalled();
    });

    it("makes no request for another person's sign-up", async () => {
      mockSignup.form = { ...storedForm, email: 'bia@example.com' };
      mockSignup.pendingEmail = 'bia@example.com';

      await expect(ProfileService.completePendingSignup()).resolves.toBeNull();
      expect(post).not.toHaveBeenCalled();
    });

    it("creates the profile from the user's stored form", async () => {
      mockSignup.form = storedForm;
      post.mockResolvedValueOnce(profile);

      await expect(ProfileService.completePendingSignup()).resolves.toBe(
        profile,
      );
      expect(post).toHaveBeenCalledWith('/profile', toSignupDto(storedForm));
    });

    it('creates the profile of a confirmed account with no stored form', async () => {
      mockSignup.pendingEmail = 'ana@example.com';
      post.mockResolvedValueOnce(profile);

      await ProfileService.completePendingSignup();
      expect(post).toHaveBeenCalledWith('/profile', fromIdToken);
      expect(mockSignup.clear).toHaveBeenCalled();
    });
  });

  describe('ProfileService.loadAfterSignIn', () => {
    it('creates the profile of a pending sign-up without loading it', async () => {
      mockSignup.form = storedForm;
      post.mockResolvedValueOnce(profile);

      await expect(ProfileService.loadAfterSignIn()).resolves.toBe(profile);
      expect(get).not.toHaveBeenCalled();
    });

    it('loads the profile through the given loader', async () => {
      const load = jest.fn(() => Promise.resolve(profile));

      await expect(ProfileService.loadAfterSignIn(load)).resolves.toBe(profile);
      expect(load).toHaveBeenCalled();
      expect(post).not.toHaveBeenCalled();
    });

    it('creates the profile when it is missing (404)', async () => {
      get.mockRejectedValueOnce(httpError(404));
      post.mockResolvedValueOnce(profile);

      await expect(ProfileService.loadAfterSignIn()).resolves.toBe(profile);
      expect(post).toHaveBeenCalledWith('/profile', fromIdToken);
    });

    it('throws other errors without creating a profile', async () => {
      get.mockRejectedValueOnce(httpError(500));

      await expect(ProfileService.loadAfterSignIn()).rejects.toMatchObject({
        status: 500,
      });
      expect(post).not.toHaveBeenCalled();
    });
  });
});
