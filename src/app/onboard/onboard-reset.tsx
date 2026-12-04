import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FC, useState } from 'react';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import TextInput from '@/components/form/text-input';
import { useConfirmEmail } from '@/hooks/use-sign-in';
import AuthService, {
  INVALID_PARAMETER_ERROR,
  TOO_MANY_ATTEMPTS_ERRORS,
} from '@/services/auth.service';
import ToastService from '@/services/toast.service';

interface ResetForm {
  email: string;
}

// code sent (or simulated for an unknown email), or the email was never confirmed
type ResetDialog = { type: 'sent' | 'unconfirmed'; email: string } | null;

const OnboardReset: FC = () => {
  const [dialog, setDialog] = useState<ResetDialog>(null);

  const { control, handleSubmit } = useForm<ResetForm>({
    defaultValues: { email: '' },
  });

  const { confirmEmail, isPending: isConfirmPending } = useConfirmEmail();

  const { mutate, isPending } = useMutation({
    mutationFn: (email: string) => AuthService.resetPassword(email),
    onSuccess: (_, email) => setDialog({ type: 'sent', email }),
    onError: (error, email) => {
      if (error.name === INVALID_PARAMETER_ERROR) {
        setDialog({ type: 'unconfirmed', email });
        return;
      }
      if (TOO_MANY_ATTEMPTS_ERRORS.includes(error.name)) {
        ToastService.error(
          'Muitas tentativas.',
          'Aguarde alguns minutos e tente novamente.',
        );
        return;
      }
      ToastService.error('Não foi possível enviar o e-mail. Tente novamente.');
    },
  });

  // the new password screen, whether or not the account exists
  const onCodeSent = () => {
    if (!dialog) return;
    setDialog(null);
    router.push({
      pathname: '/onboard/onboard-new-password',
      params: { email: dialog.email },
    });
  };

  const onConfirmEmail = () => {
    if (!dialog) return;
    confirmEmail(dialog.email, () => {
      setDialog(null);
      router.push('/onboard/onboard-confirmation');
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, paddingHorizontal: 24 }}>
      <View style={{ flex: 1, justifyContent: 'center', gap: 16 }}>
        <Text variant="headlineSmall">Informe o seu e-mail</Text>
        <TextInput
          control={control}
          name="email"
          label="E-mail"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          rules={{
            required: 'E-mail é obrigatório',
            pattern: {
              value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
              message: 'E-mail inválido',
            },
          }}
        />
      </View>
      <View style={{ paddingBottom: 16 }}>
        <Button
          mode="contained"
          onPress={() => handleSubmit(({ email }) => mutate(email.trim()))()}
          loading={isPending}
          disabled={isPending || isConfirmPending}
          labelStyle={{ fontSize: 16 }}
        >
          Alterar Senha
        </Button>
      </View>
      <Portal>
        <Dialog visible={dialog?.type === 'sent'} onDismiss={onCodeSent}>
          <Dialog.Icon icon="email-check-outline" />
          <Dialog.Title style={{ textAlign: 'center' }}>
            Código enviado!
          </Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              Se houver uma conta com o e-mail{' '}
              <Text style={{ fontWeight: 'bold' }}>{dialog?.email}</Text>,
              enviamos um código de 6 dígitos para redefinir sua senha.
            </Text>
            <Text variant="bodyMedium" style={{ marginTop: 12 }}>
              Caso não encontre o e-mail, verifique também a pasta de spam ou
              lixo eletrônico.
            </Text>
            <Text variant="bodyMedium" style={{ marginTop: 12 }}>
              O código é válido por 1 hora.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button mode="contained" onPress={onCodeSent}>
              Entendi
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog
          visible={dialog?.type === 'unconfirmed'}
          onDismiss={() => !isConfirmPending && setDialog(null)}
        >
          <Dialog.Icon icon="email-alert-outline" />
          <Dialog.Title style={{ textAlign: 'center' }}>
            Confirme seu e-mail
          </Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              O e-mail{' '}
              <Text style={{ fontWeight: 'bold' }}>{dialog?.email}</Text> ainda
              não foi confirmado. Confirme-o primeiro para poder redefinir sua
              senha.
            </Text>
            <Text variant="bodyMedium" style={{ marginTop: 12 }}>
              Enviaremos um código de confirmação para ele.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDialog(null)} disabled={isConfirmPending}>
              Cancelar
            </Button>
            <Button
              mode="contained"
              onPress={onConfirmEmail}
              loading={isConfirmPending}
              disabled={isConfirmPending}
            >
              Confirmar e-mail
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SafeAreaView>
  );
};

export default OnboardReset;
