import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FC } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import PasswordFields, {
  PasswordFieldValues,
} from '@/components/form/password-fields';
import { getPasswordStrength } from '@/helpers';
import AlertService from '@/services/alert.service';
import AuthService, {
  INVALID_PASSWORD_ERROR,
  USERNAME_EXISTS_ERROR,
} from '@/services/auth.service';
import ToastService from '@/services/toast.service';
import { useSignupStore } from '@/stores/signup.store';

const OnboardPassword: FC = () => {
  const { control, handleSubmit } = useForm<PasswordFieldValues>({
    defaultValues: { password: '', confirmPassword: '' },
  });

  const password = useWatch({ control, name: 'password' });

  const form = useSignupStore((s) => s.form);
  const step = useSignupStore((s) => s.step);
  const pendingEmail = useSignupStore((s) => s.pendingEmail);
  const setStep = useSignupStore((s) => s.setStep);

  const { canSubmit } = getPasswordStrength(password);

  const goToConfirmation = (email: string) => {
    setStep('confirmation', email);
    router.push('/onboard/onboard-confirmation');
  };

  // Came back from the code screen: the Cognito account already exists and
  // still waits for its code (Cognito keeps the first password).
  const resendCode = useMutation({
    mutationFn: AuthService.resendSignUpCode,
    onSuccess: (_, email) => {
      ToastService.success('Enviamos um novo código para o seu e-mail.');
      goToConfirmation(email);
    },
    onError: () =>
      AlertService.error('Não foi possível enviar o código. Tente novamente.'),
  });

  const signUp = useMutation({
    mutationFn: AuthService.signUp,
    onSuccess: (_, { email }) => goToConfirmation(email),
    onError: (error) => {
      if (error.name === USERNAME_EXISTS_ERROR) {
        AlertService.error(
          'Este e-mail já está cadastrado.',
          'Entre na sua conta.',
        );
        router.push('/onboard/onboard-signin');
        return;
      }
      if (error.name === INVALID_PASSWORD_ERROR) {
        AlertService.error(
          'Senha inválida.',
          'Use ao menos 8 caracteres e uma letra minúscula.',
        );
        return;
      }
      AlertService.error('Não foi possível criar sua conta. Tente novamente.');
    },
  });

  const onSubmit = ({ password: pw }: PasswordFieldValues) => {
    if (!form) {
      ToastService.error('Preencha seus dados novamente.');
      router.back();
      return;
    }
    // an edited email (back on the sign-up form) starts a new account
    if (step === 'confirmation' && pendingEmail === form.email) {
      resendCode.mutate(form.email);
      return;
    }
    signUp.mutate({ name: form.name, email: form.email, password: pw });
  };

  const isPending = signUp.isPending || resendCode.isPending;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <KeyboardAwareScrollView
        bottomOffset={20}
        contentContainerStyle={styles.container}
      >
        <Text variant="headlineMedium">Crie sua senha:</Text>
        <PasswordFields control={control} />
      </KeyboardAwareScrollView>
      <View style={styles.buttons}>
        <Button
          mode="contained"
          onPress={() => handleSubmit(onSubmit)()}
          disabled={!canSubmit || isPending}
          loading={isPending}
        >
          Definir Senha
        </Button>
        <Button onPress={() => router.back()} disabled={isPending}>
          Voltar
        </Button>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 16,
  },
  buttons: {
    gap: 8,
    padding: 16,
  },
});

export default OnboardPassword;
