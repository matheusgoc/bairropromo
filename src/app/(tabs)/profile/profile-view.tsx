import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { FC, memo, ReactNode, useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';
import {
  Avatar,
  Button,
  Card,
  Divider,
  Icon,
  Text,
  useTheme,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import Dialog from '@/components/ui/dialog';
import SkeletonCircle from '@/components/ui/skeleton/skeleton-circle';
import SkeletonText from '@/components/ui/skeleton/skeleton-text';
import { extractInitials } from '@/helpers';
import useAppTheme from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import {
  profileQuery,
  useProfile,
  useProfileSummary,
} from '@/hooks/use-profile';
import { useSubscription } from '@/hooks/use-subscription';
import ProfileSummaryModel from '@/models/profile-summary.model';
import ProfileService from '@/services/profile.service';
import ToastService from '@/services/toast.service';
import { useAuthStore } from '@/stores/auth.store';

const SubscriptionSuccessCard: FC = () => (
  <Card mode="contained" style={{ marginTop: 20 }}>
    <Card.Title title="Minha Assinatura" titleStyle={{ fontWeight: 'bold' }} />
    <Card.Content>
      <Text variant="bodyMedium">
        Parabéns! A sua inscrição já está completa.
      </Text>
      <Text variant="bodyMedium" style={{ marginVertical: 10 }}>
        Aproveite as promoções exclusivas do seu bairro.
      </Text>
    </Card.Content>
    <Card.Actions style={{ justifyContent: 'center', marginBottom: 10 }}>
      <Button mode="contained">Quero modificar minha assinatura!</Button>
    </Card.Actions>
  </Card>
);

const SubscriptionPendingCard: FC = () => (
  <Card mode="contained" style={{ marginTop: 20 }}>
    <Card.Title title="Minha Assinatura" titleStyle={{ fontWeight: 'bold' }} />
    <Card.Content>
      <Text variant="bodyMedium">
        Opa! Estamos passando por dificuldades para realizar o pagamento da sua
        assinatura.
      </Text>
    </Card.Content>
    <Card.Actions style={{ justifyContent: 'center', marginVertical: 10 }}>
      <Button mode="contained">Regularizar minha assinatura</Button>
    </Card.Actions>
  </Card>
);

const SubscriptionNotAppliedCard: FC = () => (
  <Card mode="contained" style={{ marginTop: 20 }}>
    <Card.Title title="Minha Assinatura" titleStyle={{ fontWeight: 'bold' }} />
    <Card.Content>
      <Text variant="bodyMedium">
        Seja membro e aproveite as ofertas exclusivas do seu bairro.
      </Text>
      <Divider style={{ marginVertical: 10 }} />
      <View style={{ alignItems: 'center' }}>
        <Text
          variant="titleMedium"
          style={{ alignSelf: 'flex-start', marginBottom: 10 }}
        >
          Por apenas:
        </Text>
        <Text
          variant="headlineLarge"
          style={{ fontWeight: 'bold', fontSize: 38 }}
        >
          R$ 9,90 <Text variant="bodyMedium">por mês</Text>
        </Text>
      </View>
    </Card.Content>
    <Card.Actions style={{ justifyContent: 'center', marginVertical: 10 }}>
      <Button
        mode="contained"
        onPress={() => router.push('/onboard/onboard-apply')}
      >
        Quero ser membro do bairro!
      </Button>
    </Card.Actions>
  </Card>
);

interface PlaceCardProps {
  onPress: () => void;
  loading?: boolean;
}

interface MyPlacesCardProps {
  onPress: () => void;
  summary?: ProfileSummaryModel;
  loading?: boolean;
}

// the counts are left out when the summary couldn't be loaded
const MyPlacesCard: FC<MyPlacesCardProps> = ({ onPress, summary, loading }) => (
  <Card mode="contained" style={{ marginTop: 20 }}>
    <Card.Title title="Meus Locais" titleStyle={{ fontWeight: 'bold' }} />
    <Card.Content>
      <Text variant="bodyMedium">Você possui um perfil empreendedor.</Text>
      {loading && <SummarySkeleton />}
      {!loading && summary && <SummaryCounts summary={summary} />}
    </Card.Content>
    <Card.Actions style={{ justifyContent: 'center', marginVertical: 10 }}>
      <Button mode="contained" onPress={onPress}>
        Gerenciar Locais
      </Button>
    </Card.Actions>
  </Card>
);

interface SummaryRowProps {
  label: string;
  active: number;
  total: number;
  activeLabel: string;
  children?: ReactNode; // shown after the count, e.g. a badge
}

// the label, highlighted, above the active count in large type
const SummaryRow: FC<SummaryRowProps> = ({
  label,
  active,
  total,
  activeLabel,
  children,
}) => {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <View>
        <Text
          variant="titleMedium"
          style={{ color: colors.primary, fontWeight: 'bold' }}
        >
          {label}
        </Text>
        <Text variant="bodyLarge">
          <Text variant="titleLarge" style={{ fontWeight: 'bold' }}>
            {active}
          </Text>{' '}
          {activeLabel} de {total}
        </Text>
      </View>
      {children}
    </View>
  );
};

const SummaryCounts: FC<{ summary: ProfileSummaryModel }> = ({
  summary: { places, offers },
}) => {
  const { colors } = useAppTheme();
  return (
    <View style={{ marginBottom: 10 }}>
      <View
        style={{
          display: 'flex',
          flexDirection: 'row',
          gap: 100,
          marginTop: 30,
        }}
      >
        <SummaryRow
          label="Locais"
          active={places.active}
          total={places.total}
          activeLabel={places.active === 1 ? 'ativo' : 'ativos'}
        />
        <SummaryRow
          label="Promoções"
          active={offers.active}
          total={offers.total}
          activeLabel={offers.active === 1 ? 'ativa' : 'ativas'}
        />
      </View>
      {places.reviewing > 0 && (
        // in the warning color: places waiting on the admin's review
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf: 'flex-start',
            gap: 4,
            marginTop: 6,
            paddingVertical: 4,
          }}
        >
          <Icon source="clock-outline" size={14} color={colors.warning} />
          <Text
            variant="labelLarge"
            style={{ color: colors.warning, fontWeight: '600' }}
          >
            Em revisão: {places.reviewing}
          </Text>
        </View>
      )}
    </View>
  );
};

const SummarySkeletonRow: FC = () => (
  <View style={{ flexDirection: 'row', gap: 12 }}>
    <SkeletonText width="30%" height={20} />
    <SkeletonText width="35%" height={20} />
  </View>
);

const SummarySkeleton: FC = () => (
  <View style={{ display: 'flex', gap: 12, marginTop: 10 }}>
    <Divider style={{ marginVertical: 12 }} />
    <SummarySkeletonRow />
    <Divider style={{ marginVertical: 12 }} />
    <SummarySkeletonRow />
    <Divider style={{ marginVertical: 12 }} />
  </View>
);

const MyPlacesNotAppliedCard: FC<PlaceCardProps> = ({ onPress, loading }) => (
  <Card mode="contained" style={{ marginTop: 20 }}>
    <Card.Title title="Meus Locais" titleStyle={{ fontWeight: 'bold' }} />
    <Card.Content>
      <Text variant="bodyMedium">
        Você administra algum negócio local e gostaria de compartilhar
        promoções, descontos e ofertas no bairro?
      </Text>
      <Text variant="bodyMedium" style={{ paddingTop: 20 }}>
        Faça parte da nossa comunidade!
      </Text>
    </Card.Content>
    <Card.Actions style={{ justifyContent: 'center', marginVertical: 10 }}>
      <Button
        mode="contained"
        onPress={onPress}
        loading={loading}
        disabled={loading}
      >
        Gerenciar Locais
      </Button>
    </Card.Actions>
  </Card>
);

const ProfileView: FC = () => {
  const { signOut } = useAuth();
  const { setStatus } = useSubscription();
  const theme = useTheme();
  const queryClient = useQueryClient();

  const { mutate: mutateSignout, isPending: isSigningOut } = useMutation({
    mutationFn: ProfileService.signout,
    onSuccess: () => {
      signOut();
      // back to browsing the places, with the sign-in form open over them
      router.navigate('/(tabs)/place/place-list');
      router.push('/onboard/onboard-signin');
    },
  });

  const handleSignOut = useCallback(() => {
    Alert.alert('Sair da conta', 'Deseja realmente sair da sua conta?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => mutateSignout() },
    ]);
  }, [mutateSignout]);

  const { data: profile, isPending, isRefetching } = useProfile();
  const { data: summary, isLoading: isSummaryLoading } = useProfileSummary();

  // prefix match: the profile and, while it's enabled, its summary
  const handleRefresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: profileQuery.queryKey });
  }, [queryClient]);

  const goToPlacePage = useCallback(() => {
    router.navigate('/profile/place/place-list');
  }, []);

  const { mutate: mutateConvert, isPending: isConverting } = useMutation({
    mutationFn: ProfileService.convert,
    onSuccess: (converted) => {
      queryClient.setQueryData(profileQuery.queryKey, converted);
      // the place lists are scoped by the role
      queryClient.invalidateQueries({ queryKey: ['places'] });
      ToastService.success('Perfil empreendedor ativado!');
      goToPlacePage();
    },
    onError: () => {
      ToastService.error(
        'Não foi possível ativar o perfil empreendedor. Tente novamente.',
      );
    },
  });

  const [convertDialogVisible, setConvertDialogVisible] = useState(false);

  // a customer confirms becoming an owner before managing places
  const handleManagePlaces = useCallback(() => {
    if (profile?.role === 'customer') setConvertDialogVisible(true);
    else goToPlacePage();
  }, [profile?.role, goToPlacePage]);

  const handleConfirmConvert = useCallback(() => {
    setConvertDialogVisible(false);
    mutateConvert();
  }, [mutateConvert]);

  // opening the tab signed out invites to join; the session is read on focus,
  // not as a dependency, so signing out here never triggers it
  useFocusEffect(
    useCallback(() => {
      if (!useAuthStore.getState().session) {
        router.push('/onboard/onboard-call');
      }
    }, []),
  );

  useEffect(() => {
    if (profile?.subscriptionStatus) setStatus(profile.subscriptionStatus);
  }, [profile?.subscriptionStatus, setStatus]);

  if (isPending || !profile) return <LoadingSkeleton />;

  const isOwner = ['owner', 'admin', 'master'].includes(profile.role ?? '');
  const greeting =
    profile.gender === 'F' ? 'Seja bem-vinda,' : 'Seja bem-vindo,';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, paddingHorizontal: 15 }}>
      <Text variant="titleMedium" style={{ margin: 20 }}>
        {greeting}
      </Text>
      <View style={{ alignItems: 'center' }}>
        <Avatar.Text size={80} label={extractInitials(profile.name)} />
        <Text variant="headlineMedium">{profile.name}</Text>
      </View>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={handleRefresh} />
        }
      >
        {profile.subscriptionStatus === 'success' && (
          <SubscriptionSuccessCard />
        )}
        {profile.subscriptionStatus === 'pending' && (
          <SubscriptionPendingCard />
        )}
        {profile.subscriptionStatus === 'not_applied' && (
          <SubscriptionNotAppliedCard />
        )}
        {isOwner ? (
          <MyPlacesCard
            onPress={goToPlacePage}
            summary={summary}
            loading={isSummaryLoading}
          />
        ) : (
          <MyPlacesNotAppliedCard
            onPress={handleManagePlaces}
            loading={isConverting}
          />
        )}
        <Button
          icon="account-edit"
          mode="outlined"
          onPress={() => router.navigate('/profile/profile-form')}
          style={{ marginTop: 20 }}
        >
          Minha Conta
        </Button>
        <Button
          icon="lock-reset"
          mode="outlined"
          onPress={() => router.navigate('/profile/profile-password')}
          style={{ marginTop: 12 }}
        >
          Alterar minha senha
        </Button>
        <Button
          icon="email-edit-outline"
          mode="outlined"
          onPress={() => router.navigate('/profile/profile-email')}
          style={{ marginTop: 12 }}
        >
          Alterar meu e-mail
        </Button>
        <Button
          icon="logout"
          onPress={handleSignOut}
          loading={isSigningOut}
          disabled={isSigningOut}
          textColor={theme.colors.error}
          style={{ marginTop: 24, marginBottom: 16 }}
        >
          Sair da conta
        </Button>
      </ScrollView>
      <Dialog
        visible={convertDialogVisible}
        onDismiss={() => setConvertDialogVisible(false)}
        title="Gerenciar locais"
        message="Ao continuar, você terá um perfil empreendedor e poderá cadastrar e gerenciar seus locais e as promoções deles, além de participar como membro de outros locais. Deseja continuar?"
        actions={[
          {
            label: 'Cancelar',
            callback: () => setConvertDialogVisible(false),
          },
          {
            label: 'Continuar',
            isPrimary: true,
            callback: handleConfirmConvert,
          },
        ]}
      />
    </SafeAreaView>
  );
};

const LoadingSkeleton: FC = memo(() => (
  <SafeAreaView edges={['top']} style={{ flex: 1, paddingHorizontal: 15 }}>
    <Text variant="titleMedium" style={{ margin: 20 }}>
      Seja bem-vindo(a),
    </Text>
    <View style={{ alignItems: 'center', gap: 12, marginBottom: 10 }}>
      <SkeletonCircle size={80} />
      <SkeletonText width="70%" height={28} />
    </View>
    <ScrollView>
      <Card mode="contained" style={{ marginTop: 20 }}>
        <Card.Title
          title="Minha Assinatura"
          titleStyle={{ fontWeight: 'bold' }}
        />
        <Card.Content style={{ gap: 10 }}>
          <SkeletonText width="90%" height={14} />
          <SkeletonText width="70%" height={14} />
        </Card.Content>
        <View style={{ alignItems: 'center', marginTop: 25, marginBottom: 15 }}>
          <SkeletonText width="45%" height={36} />
        </View>
      </Card>
      <Card mode="contained" style={{ marginTop: 20 }}>
        <Card.Title title="Meus Locais" titleStyle={{ fontWeight: 'bold' }} />
        <Card.Content style={{ gap: 10 }}>
          <SkeletonText width="70%" height={14} />
          <Divider style={{ marginVertical: 10 }} />
          <SkeletonText width="50%" height={14} />
          <SkeletonText width="55%" height={14} />
        </Card.Content>
        <View style={{ alignItems: 'center', marginTop: 25, marginBottom: 15 }}>
          <SkeletonText width="45%" height={36} />
        </View>
      </Card>
    </ScrollView>
  </SafeAreaView>
));

LoadingSkeleton.displayName = 'LoadingSkeleton';

export default ProfileView;
