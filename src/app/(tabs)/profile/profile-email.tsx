import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FC } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button, Text } from 'react-native-paper';

import TextInput from '@/components/form/text-input';
import useAppTheme from '@/hooks/use-app-theme';
import { useProfile } from '@/hooks/use-profile';
import AuthService, {
  describeEmailChangeError,
  isSessionEndedError,
} from '@/services/auth.service';
import { sameEmail } from '@/services/profile.service';
import SessionService from '@/services/session.service';
import ToastService from '@/services/toast.service';

interface ChangeEmailForm {
  email: string;
}

/**
 * Requests a change of the signed-in user's email: Cognito emails a code to the new one,
 * confirmed on `profile-email-code`
 *
 * the current email stays the account's until the code is confirmed (the pool's keepOriginal),
 * so leaving before that changes nothing, and nothing is stored about it
 */
const ProfileEmail: FC = () => {
  const theme = useAppTheme();
  const { data: profile } = useProfile();

  const { control, handleSubmit } = useForm<ChangeEmailForm>({
    defaultValues: { email: '' },
  });
  const email = useWatch({ control, name: 'email' });

  const { mutate, isPending } = useMutation({
    mutationFn: AuthService.requestEmailChange,
    onSuccess: (_, requested) => {
      router.push({
        pathname: '/profile/profile-email-code',
        params: { email: requested },
      });
    },
    onError: (error) => {
      if (isSessionEndedError(error)) {
        // signs out; the root layout opens the sign-in sheet
        void SessionService.expire();
        return;
      }
      const { title, message } = describeEmailChangeError(error);
      ToastService.error(title, message);
    },
  });

  if (!profile) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const submit = handleSubmit(({ email: requested }) =>
    mutate(requested.trim()),
  );

  return (
    <KeyboardAwareScrollView
      bottomOffset={20}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text
        variant="bodyLarge"
        style={{ color: theme.colors.onSurfaceVariant }}
      >
        Enviaremos um código para o novo e-mail. Até você confirmar, seu e-mail
        atual continua valendo.
      </Text>
      <View>
        <Text
          variant="labelLarge"
          style={{ color: theme.colors.onSurfaceVariant }}
        >
          E-mail atual
        </Text>
        <Text variant="bodyLarge" style={{ fontWeight: 'bold' }}>
          {profile.email}
        </Text>
      </View>
      <TextInput
        name="email"
        control={control}
        rules={{
          required: 'Informe o novo e-mail.',
          pattern: {
            value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
            message: 'E-mail inválido!',
          },
          validate: (value) =>
            !sameEmail(value, profile.email) ||
            'O novo e-mail deve ser diferente do atual.',
        }}
        label="Novo E-mail"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        disabled={isPending}
        style={{ backgroundColor: theme.colors.surface }}
      />
      <Button
        mode="contained"
        onPress={() => submit()}
        loading={isPending}
        disabled={!email.trim() || isPending}
        labelStyle={{ fontSize: 16, fontWeight: 'bold' }}
      >
        Enviar Código
      </Button>
    </KeyboardAwareScrollView>
  );
};

export default ProfileEmail;
