import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { profileQuery } from '@/hooks/use-profile';
import AuthService from '@/services/auth.service';
import ProfileService from '@/services/profile.service';
import ToastService from '@/services/toast.service';
import { useSignupStore } from '@/stores/signup.store';

type Navigate = () => void;

/**
 * Closes `count` screens (the sign-in sheet, or the password reset screens),
 * then navigates from the screen below
 */
export const leaveTo = (navigate: Navigate, count = 1) => {
  router.dismiss(count);
  setTimeout(navigate, 0);
};

/**
 * Signed in - loads or create a profile (when not yet created)
 *
 * create the profile if the signup store still holds it otherwise load it
 * through the query, so it's one request with the root layout's
 * always fresh: the cache may be another account's
 *
 * `leave` runs the navigation to the apply screen or the tabs,
 * e.g. after closing the sign-in sheet
 */
export const useLoadProfileAfterSignIn = (
  leave: (navigate: Navigate) => void,
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      ProfileService.loadAfterSignIn(() =>
        queryClient.fetchQuery({ ...profileQuery, staleTime: 0 }),
      ),
    onSuccess: (profile) => {
      queryClient.setQueryData(profileQuery.queryKey, profile);
      leave(() =>
        profile.subscriptionStatus === 'not_applied'
          ? router.push('/onboard/onboard-apply')
          : router.replace('/(tabs)/place/place-list'),
      );
    },
    onError: () =>
      ToastService.error(
        'Não foi possível carregar seu cadastro.',
        'Tente novamente.',
      ),
  });
};

/**
 * Unconfirmed email: continue the sign-up from the code screen
 *
 * sends a new code (note: the sign-up's may have expired),
 * then `next` opens the code screen, even when sending failed
 */
export const useConfirmEmail = () => {
  const setStep = useSignupStore((s) => s.setStep);
  const resend = useMutation({ mutationFn: AuthService.resendSignUpCode });

  const confirmEmail = (email: string, next: Navigate) => {
    setStep('confirmation', email);
    resend.mutate(email, {
      onSuccess: () =>
        ToastService.success(
          'Confirme seu e-mail',
          'Enviamos um código para o seu e-mail.',
        ),
      onError: () =>
        ToastService.warn(
          'Confirme seu e-mail',
          'Não foi possível enviar o código. Peça um novo.',
        ),
      onSettled: next,
    });
  };

  return { confirmEmail, isPending: resend.isPending };
};
