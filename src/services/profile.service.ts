import { toIsoDate } from '@/helpers';
import ProfileModel from '@/models/profile.model';
import ProfileSummaryModel from '@/models/profile-summary.model';
import AuthService, { AuthIdentity } from '@/services/auth.service';
import HttpService, { HttpError } from '@/services/http.service';
import { useSignupStore } from '@/stores/signup.store';

export interface ApplyPayload {
  plan: 'monthly' | 'yearly';
}

export interface ProfileFormPayload {
  name: string;
  email: string;
  phone?: string;
  whatsapp?: boolean;
  dob?: string; // DDMMYYYY
  gender?: ProfileModel['gender'] | '';
}

// POST /profile body
export interface SignupDto {
  name: string;
  email: string;
  phone?: string;
  isWhatsapp?: boolean;
  dob?: string; // YYYY-MM-DD
  gender?: NonNullable<ProfileModel['gender']>;
}

// maps the sign-up form to the API's `POST /profile` body
export function toSignupDto(form: ProfileFormPayload): SignupDto {
  return {
    name: form.name.trim(),
    email: form.email.trim(),
    phone: form.phone?.trim(),
    isWhatsapp: !!form.whatsapp,
    dob: form.dob ? toIsoDate(form.dob) : undefined,
    gender: form.gender,
  };
}

// PUT /profile body (the email has its own flow)
export type ProfileUpdateDto = Omit<SignupDto, 'email'>;

// maps the profile form to the API's `PUT /profile` body
export function toProfileUpdateDto(form: ProfileFormPayload): ProfileUpdateDto {
  return {
    name: form.name.trim(),
    phone: form.phone?.trim() || undefined, // the API rejects blank fields
    isWhatsapp: !!form.whatsapp,
    dob: form.dob ? toIsoDate(form.dob) : undefined,
    gender: form.gender,
  };
}

const sameEmail = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

const isHttpStatus = (error: unknown, status: number) =>
  error instanceof HttpError && error.status === status;

/**
 * The form to create the signed-in user's profile with
 * the stored sign-up form when it belongs to them
 * otherwise the name and email from their
 *
 * ID token
 * the app was reinstalled before the profile was created
 */
export function signupFormFor(
  identity: AuthIdentity,
  stored: ProfileFormPayload | null,
): ProfileFormPayload {
  if (stored && sameEmail(stored.email, identity.email)) return stored;
  return { name: identity.name, email: identity.email };
}

const mockProfile: ProfileModel = {
  id: '1',
  name: 'João da Silva',
  email: 'joao.silva@example.com',
  phone: '31 99999-9999',
  dob: '1990-05-15',
  gender: 'M',
  role: 'customer',
  subscriptionStatus: 'not_applied',
};

const ProfileService = {
  /**
   * Retrieves the signed-in user's profile
   *
   * 404 when their sign-up stopped before `POST /profile`
   */
  get: () => HttpService.get<ProfileModel>('/profile'),

  /**
   * Counts the signed-in owner's places and offers, or the whole catalog's for an admin
   *
   * 403 for any other role
   */
  summary: () => HttpService.get<ProfileSummaryModel>('/profile/summary'),

  /**
   * creates the signed-in user's profile
   *
   * from their stored sign-up form
   * or from their ID token's name and email when the form is missing
   * or another person's loads it instead when it already exists (409)
   *
   * clears the stored sign-up once it's done
   * but keeps one that belongs to another email
   */
  create: async (identity?: AuthIdentity): Promise<ProfileModel> => {
    const { name, email } = identity ?? (await AuthService.getIdentity());
    const stored = useSignupStore.getState().form;
    let profile: ProfileModel;
    try {
      profile = await ProfileService.signup(
        signupFormFor({ name, email }, stored),
      );
    } catch (error) {
      // 409: created meanwhile (e.g. by the confirmation screen)
      if (!isHttpStatus(error, 409)) throw error;
      profile = await ProfileService.get();
    }

    const { form, pendingEmail, clear } = useSignupStore.getState();
    if (
      sameEmail(form?.email, profile.email) ||
      sameEmail(pendingEmail, profile.email)
    ) {
      clear();
    }
    return profile;
  },

  /**
   * Finishes an incomplete sign-up that stopped before API sign-up (POST /profile)
   * e.g. the app was killed
   *
   * the signup store keeps a sign-up data until its profile is created
   *
   * only a local check without API request is done
   * unless the store still holds the signed-in user's sign-up
   */
  completePendingSignup: async (): Promise<ProfileModel | null> => {
    const { form, pendingEmail } = useSignupStore.getState();
    if (!form && !pendingEmail) return null;

    const identity = await AuthService.getIdentity();
    const isTheirs =
      sameEmail(form?.email, identity.email) ||
      sameEmail(pendingEmail, identity.email);

    return isTheirs ? ProfileService.create(identity) : null;
  },

  /**
   * Load or create a profile when pending on API
   */
  loadAfterSignIn: async (
    load?: () => Promise<ProfileModel>,
  ): Promise<ProfileModel> => {
    const created = await ProfileService.completePendingSignup();
    if (created) return created;

    try {
      return await (load ?? ProfileService.get)();
    } catch (error) {
      if (!isHttpStatus(error, 404)) throw error;
      return ProfileService.create();
    }
  },

  /**
   * updates the signed-in user's profile, except the email
   * first on the API, then the name on Cognito
   *
   * throws when either fails: saving again repeats both
   */
  update: async (form: ProfileFormPayload): Promise<ProfileModel> => {
    const profile = await HttpService.put<ProfileModel>(
      '/profile',
      toProfileUpdateDto(form),
    );
    await AuthService.updateName(profile.name);
    return profile;
  },

  /**
   * converts the signed-in customer to an owner
   *
   * sends no body: the API ignores a non-admin's `id`/`type`
   */
  convert: () => HttpService.patch<ProfileModel>('/profile/convert'),

  /**
   * creates the API profile for the signed-in Cognito user
   *
   * the API takes the user's Cognito id (`sub`) from the token
   */
  signup: (form: ProfileFormPayload) =>
    HttpService.post<ProfileModel>('/profile', toSignupDto(form)),

  apply: async (_data: ApplyPayload): Promise<ProfileModel> => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return { ...mockProfile, subscriptionStatus: 'success' };
  },

  signout: async (): Promise<void> => {
    await AuthService.signOut();
  },
};

export default ProfileService;
