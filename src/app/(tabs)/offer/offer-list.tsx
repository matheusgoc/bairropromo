import dayjs from 'dayjs';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { FC, memo, useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Avatar,
  Button,
  Divider,
  Icon,
  List as RNPList,
  Text,
  useTheme,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import EmptyState from '@/components/ui/empty-state';
import List from '@/components/ui/list';
import OfferStatusBadge from '@/components/ui/offer-status-badge';
import SkeletonCircle from '@/components/ui/skeleton/skeleton-circle';
import SkeletonText from '@/components/ui/skeleton/skeleton-text';
import SubscriptionDialog from '@/components/ui/subscription-dialog';
import { extractInitials } from '@/helpers';
import { useAuth } from '@/hooks/use-auth';
import { useCustomerOffers } from '@/hooks/use-customer-offers';
import { useSubscription } from '@/hooks/use-subscription';
import CustomerOfferModel from '@/models/customer-offer.model';

interface OfferProps {
  offer: CustomerOfferModel;
}

const Offer: FC<OfferProps> = memo(({ offer }) => {
  const styles = usePlaceStyles(offer?.status ?? 'active');
  const { isSubscribed } = useSubscription();
  const [subscriptionDialog, setSubscriptionDialog] = useState(false);

  const showOfferCode = () => {
    if (!isSubscribed) {
      setSubscriptionDialog(true);
      return;
    }
    // the application's id, not the offer's
    router.navigate({
      pathname: '/offer/offer-code/[id]',
      params: { id: offer.id },
    });
  };

  return (
    <View>
      <RNPList.Item
        title={
          <View>
            <Text variant="titleMedium">{offer.place?.name}</Text>
            {offer.location && (
              <Text variant="titleSmall">
                {`${offer.location.name} | ${offer.location.city} - ${offer.location.state}`}
              </Text>
            )}
          </View>
        }
        titleNumberOfLines={2}
        description={offer.title}
        descriptionNumberOfLines={4}
        containerStyle={styles.container}
        contentStyle={styles.content}
        titleStyle={styles.title}
        left={() =>
          offer.place?.logo ? (
            <Image
              source={offer.place.logo}
              contentFit="cover"
              transition={1000}
              alt={`Logo de ${offer.place.name}.`}
              style={styles.logo}
            />
          ) : (
            <Avatar.Text
              size={50}
              label={extractInitials(offer.place?.name)}
              style={styles.avatar}
            />
          )
        }
        right={() =>
          offer.status === 'active' ? (
            <RNPList.Icon icon="qrcode" style={styles.qrcodeIcon} />
          ) : undefined
        }
        onPress={offer.status === 'active' ? showOfferCode : undefined}
      />
      {offer.end && (
        <Text variant="labelSmall" style={styles.expiration}>
          Válido até {dayjs(offer.end).format('DD/MM/YYYY [às] HH:mm')}.
        </Text>
      )}
      {offer.status && offer.status !== 'active' ? (
        <OfferStatusBadge status={offer.status} />
      ) : null}
      <Divider />
      <SubscriptionDialog
        visible={subscriptionDialog}
        onDismiss={() => setSubscriptionDialog(false)}
        onSubscribe={() => router.push('/onboard/onboard-apply')}
      />
    </View>
  );
});

Offer.displayName = 'Offer';

const usePlaceStyles = (status: CustomerOfferModel['status']) => {
  const theme = useTheme();
  return StyleSheet.create({
    logo: {
      width: 50,
      height: 50,
      borderRadius: 50,
      opacity: status === 'active' ? 1 : 0.5,
    },
    avatar: {
      opacity: status === 'active' ? 1 : 0.5,
    },
    container: {
      marginLeft: 10,
    },
    content: {
      opacity: status === 'active' ? 1 : 0.5,
    },
    title: {
      marginBottom: 10,
    },
    qrcodeIcon: {
      padding: 15,
    },
    expiration: {
      marginLeft: 75,
      paddingBottom: 10,
      fontWeight: 'bold',
      color: theme.colors.tertiary,
      opacity: status === 'active' ? 1 : 0.5,
    },
  });
};

const OfferList: FC = () => {
  const { isSignedIn } = useAuth();
  const { isSubscribed } = useSubscription();
  const {
    data,
    isPending,
    isError,
    isRefetching,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
    refetch,
  } = useCustomerOffers();

  const offers = data?.pages.flatMap((page) => page.data) ?? [];

  const handleInfiniteScroll = useCallback(() => {
    if (isFetchingNextPage || !hasNextPage) return;
    fetchNextPage();
  }, [isFetchingNextPage, hasNextPage, fetchNextPage]);

  const handleRefresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  // the query is off while signed out, and an off query stays pending: check first
  if (!isSignedIn) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1 }}>
        <EmptyState
          icon="account-lock-outline"
          title="Faça parte do Bairro!"
          subtitle="Suas promoções aparecem aqui!"
        >
          <Button
            mode="contained"
            icon="login"
            onPress={() => router.push('/onboard/onboard-call')}
          >
            Entrar
          </Button>
        </EmptyState>
      </SafeAreaView>
    );
  }

  // flex: 1, or the empty state's ScrollView collapses to no height
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1 }}>
      <List
        data={offers}
        hasNextPage={!!hasNextPage}
        keyExtractor={(offer: CustomerOfferModel) => offer.id}
        renderItem={({ item }: { item: CustomerOfferModel }) => (
          <Offer offer={item} />
        )}
        onEndReached={handleInfiniteScroll}
        onRefresh={handleRefresh}
        isLoading={isPending || isRefetching}
        loading={<LoadingSkeleton />}
        isEmpty={offers.length === 0}
        empty={
          isError ? (
            <EmptyState
              icon="cloud-alert-outline"
              title="Erro ao carregar as promoções!"
              subtitle="Puxe para baixo para tentar novamente."
            />
          ) : (
            <NoOffersEmptyState needsSubscription={!isSubscribed} />
          )
        }
      />
    </SafeAreaView>
  );
};

interface NoOffersEmptyStateProps {
  /** Not a member yet: explain that offers need a subscription. */
  needsSubscription: boolean;
}

const NoOffersEmptyState: FC<NoOffersEmptyStateProps> = ({
  needsSubscription,
}) =>
  needsSubscription ? (
    <EmptyState
      icon="star-circle-outline"
      title="Nenhuma promoção ainda!"
      subtitle="Assine e seja membro do bairro para aproveitar as promoções exclusivas!"
    >
      <Button
        mode="contained"
        icon="star"
        onPress={() => router.push('/onboard/onboard-apply')}
      >
        Quero ser membro do bairro!
      </Button>
    </EmptyState>
  ) : (
    <EmptyState title="Nenhuma promoção por aqui!" />
  );

const LoadingSkeleton: FC = memo(() => {
  const theme = useTheme();
  return (
    <ScrollView>
      {Array.from({ length: 15 }).map((_, i) => (
        <View key={i}>
          <View style={{ flexDirection: 'row', gap: 10, margin: 10 }}>
            <SkeletonCircle size={50} />
            <View style={{ gap: 5, width: '70%' }}>
              <SkeletonText width="60%" height={20} />
              <SkeletonText width="100%" height={10} />
              <SkeletonText width="80%" height={10} />
              <SkeletonText width="60%" height={10} />
            </View>
            <View style={{ alignSelf: 'center' }}>
              <Icon source="qrcode" size={25} color={theme.colors.outline} />
            </View>
          </View>
          <Divider />
        </View>
      ))}
    </ScrollView>
  );
});

LoadingSkeleton.displayName = 'LoadingSkeleton';

export default OfferList;
