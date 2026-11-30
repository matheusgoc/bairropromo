import { Href, router } from 'expo-router';
import { FC, useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import OptionCard from '@/components/ui/option-card';
import { SignupStep, useSignupStore } from '@/stores/signup.store';

// steps that come before sign-in; at 'profile', sign-in is the next step
const RESUME_ROUTES: Partial<Record<SignupStep, Href>> = {
  password: '/onboard/onboard-password',
  confirmation: '/onboard/onboard-confirmation',
};

const OnboardGate: FC = () => {
  const [option, setOption] = useState<'no' | 'yes' | null>(null);

  const form = useSignupStore((s) => s.form);
  const step = useSignupStore((s) => s.step);
  const pendingEmail = useSignupStore((s) => s.pendingEmail);

  // before sign-in, offer to continue an incomplete sign-up
  const onSignin = () => {
    const resumeRoute = step && RESUME_ROUTES[step];
    const email = pendingEmail ?? form?.email;
    if (!resumeRoute || !email) {
      router.push('/onboard/onboard-signin');
      return;
    }
    Alert.alert(
      'Cadastro em andamento',
      `Você começou um cadastro com ${email}. Deseja continuar de onde parou?`,
      [
        {
          text: 'Entrar com outra conta',
          style: 'cancel',
          onPress: () => router.push('/onboard/onboard-signin'),
        },
        {
          text: 'Continuar cadastro',
          onPress: () => router.push(resumeRoute),
        },
      ],
    );
  };

  return (
    <SafeAreaView>
      <View
        style={{
          height: '100%',
          justifyContent: 'space-between',
          padding: 20,
        }}
      >
        <View
          style={{
            height: 200,
            justifyContent: 'flex-end',
            alignItems: 'center',
          }}
        >
          <Text
            variant="displaySmall"
            style={{ fontWeight: 'bold', textAlign: 'center' }}
          >
            Seja bem-vindo(a)
          </Text>
          <Text
            variant="displaySmall"
            style={{ fontWeight: 'bold', textAlign: 'center' }}
          >
            ao Bairro!
          </Text>
        </View>
        <View style={{ gap: 20 }}>
          <Text variant="headlineSmall">Você já tem cadastro?</Text>
          <View style={{ gap: 12 }}>
            <OptionCard
              label="Ainda não"
              selected={option === 'no'}
              onPress={() => setOption('no')}
            />
            <OptionCard
              label="Sim, já tenho"
              selected={option === 'yes'}
              onPress={() => setOption('yes')}
            />
          </View>
        </View>
        <View style={{ gap: 20 }}>
          {option && (
            <Button
              mode="contained"
              onPress={() =>
                option === 'yes'
                  ? onSignin()
                  : router.push('/onboard/onboard-signup')
              }
              labelStyle={{ fontSize: 16 }}
            >
              {option === 'no' ? 'Criar meu Cadastro' : 'Acessar meu Cadastro'}
            </Button>
          )}

          <Button onPress={() => router.back()} labelStyle={{ fontSize: 16 }}>
            Voltar
          </Button>
        </View>
      </View>
    </SafeAreaView>
  );
};

export default OnboardGate;
