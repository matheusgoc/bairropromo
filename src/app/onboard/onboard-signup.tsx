import { router } from 'expo-router';
import { FC, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import ProfileFormInputs from '@/components/form/profile-form-inputs';
import { ProfileFormPayload } from '@/services/profile.service';
import ToastService from '@/services/toast.service';
import { useSignupStore } from '@/stores/signup.store';

const EMPTY_FORM: ProfileFormPayload = {
  name: '',
  email: '',
  phone: '',
  whatsapp: false,
  dob: '',
  gender: '',
};

const OnboardSignup: FC = () => {
  const storedForm = useSignupStore((s) => s.form);
  const hydrated = useSignupStore((s) => s._hasHydrated);
  const setForm = useSignupStore((s) => s.setForm);

  const { control, handleSubmit, reset } = useForm<ProfileFormPayload>({
    defaultValues: storedForm ?? EMPTY_FORM,
  });

  // Resume an interrupted sign-up: the store may hydrate after the first render
  useEffect(() => {
    if (hydrated && storedForm) reset(storedForm);
  }, [hydrated, storedForm, reset]);

  const onSubmit = (data: ProfileFormPayload) => {
    setForm(data);
    router.push('/onboard/onboard-password');
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <KeyboardAwareScrollView
        bottomOffset={20}
        contentContainerStyle={styles.container}
      >
        <Text variant="headlineMedium">Informe seus dados:</Text>
        <ProfileFormInputs control={control} />
      </KeyboardAwareScrollView>
      <View style={styles.buttons}>
        <Button
          mode="contained"
          onPress={() =>
            handleSubmit(onSubmit, () =>
              ToastService.error('Dados incorretos!'),
            )()
          }
        >
          Continuar
        </Button>
        <Button onPress={() => router.back()}>Voltar</Button>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 20,
  },
  buttons: {
    gap: 8,
    padding: 16,
  },
});

export default OnboardSignup;
