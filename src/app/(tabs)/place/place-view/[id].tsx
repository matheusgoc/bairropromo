import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { FC, Fragment, memo, useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Card, Divider, Icon, List, Switch, Text } from 'react-native-paper';

import PlaceErrorState from '@/components/ui/place-error-state';
import SkeletonCircle from '@/components/ui/skeleton/skeleton-circle';
import SkeletonText from '@/components/ui/skeleton/skeleton-text';
import SubscriptionDialog from '@/components/ui/subscription-dialog';
import { withOfferApplied } from '@/helpers';
import { useAuth } from '@/hooks/use-auth';
import { customerOffersQuery } from '@/hooks/use-customer-offers';
import { useSubscription } from '@/hooks/use-subscription';
import OfferModel from '@/models/offer.model';
import PlaceLocationModel from '@/models/place-location.model';
import PlaceModel from '@/models/place.model';
import CustomerOfferService from '@/services/customer-offer.service';
import { isHttpStatus, retryUnlessClientError } from '@/services/http.service';
import PlaceService from '@/services/place.service';
import { SessionExpiredError } from '@/services/session.service';
import ToastService from '@/services/toast.service';

interface ApplyRequest {
  offerId: string;
  apply: boolean;
}

const PlaceView: FC = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [authDialog, setAuthDialog] = useState(false);
  const [subscriptionDialog, setSubscriptionDialog] = useState(false);

  const { isSignedIn } = useAuth();
  const { isSubscribed, setStatus } = useSubscription();

  const {
    data: place,
    error,
    isPending,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['place', id],
    queryFn: () => PlaceService.get(id),
    retry: retryUnlessClientError,
  });

  // the place's `applied` flags and the customer's offers list both changed
  const reloadApplied = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['place', id] });
    queryClient.invalidateQueries({ queryKey: customerOffersQuery.queryKey });
  }, [queryClient, id]);

  // settles the switch right away, before the reload confirms it
  const setApplied = useCallback(
    (offerId: string, applied: boolean) => {
      queryClient.setQueryData<PlaceModel>(
        ['place', id],
        (current) => current && withOfferApplied(current, offerId, applied),
      );
      reloadApplied();
    },
    [queryClient, id, reloadApplied],
  );

  const {
    mutate: requestApply,
    isPending: isApplying,
    variables: applyRequest,
  } = useMutation({
    mutationFn: ({ offerId, apply }: ApplyRequest) =>
      apply
        ? CustomerOfferService.apply(id, offerId)
        : CustomerOfferService.unapply(id, offerId),
    onSuccess: (_, { offerId, apply }) => setApplied(offerId, apply),
    onError: (e, { offerId, apply }) => {
      // the app-wide session expired flow takes over
      if (e instanceof SessionExpiredError) return;

      if (isHttpStatus(e, 402)) {
        setStatus('pending');
        setSubscriptionDialog(true);
      } else if (apply && isHttpStatus(e, 409)) {
        // applied already, e.g. on another device
        setApplied(offerId, true);
      } else if (!apply && isHttpStatus(e, 404)) {
        // no open application anymore, e.g. its code was just validated
        setApplied(offerId, false);
      } else if (!apply && isHttpStatus(e, 409)) {
        ToastService.warn(
          'Promoção utilizada',
          'O código dessa promoção acabou de ser validado.',
        );
        reloadApplied();
      } else if (isHttpStatus(e, 400) && e.code === 'OFFER_NOT_AVAILABLE') {
        ToastService.warn(
          'Promoção indisponível',
          'Essa promoção não está mais disponível.',
        );
        reloadApplied();
      } else {
        ToastService.error(
          apply
            ? 'Erro ao participar da promoção!'
            : 'Erro ao sair da promoção!',
        );
        console.error(e);
      }
    },
  });

  const toggleApplied = useCallback(
    (offer: OfferModel) => {
      if (!isSignedIn) {
        setAuthDialog(true);
        return;
      }
      const apply = !offer.applied;
      // withdrawing needs no subscription, so a customer can always leave
      if (apply && !isSubscribed) {
        setSubscriptionDialog(true);
        return;
      }
      requestApply({ offerId: offer.id, apply });
    },
    [isSignedIn, isSubscribed, requestApply],
  );

  // one request at a time: every switch waits, the one changing shows where it's going
  const pending = isApplying ? applyRequest : undefined;

  const handleRefresh = useCallback(async () => {
    const { isError } = await refetch();
    // Stale data stays on screen, so let the user know the refresh failed.
    if (isError) ToastService.error('Erro ao atualizar o local!');
  }, [refetch]);

  const styles = useStyles();

  if (isPending) return <LoadingSkeleton />;

  if (!place) {
    return (
      <PlaceErrorState
        error={error}
        isRetrying={isRefetching}
        onRetry={() => refetch()}
        fallbackHref="/place/place-list"
      />
    );
  }

  return (
    <ScrollView
      refreshControl={
        <RefreshControl onRefresh={handleRefresh} refreshing={isRefetching} />
      }
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      <View style={styles.header}>
        {place.logo && (
          <Image
            source={place.logo}
            contentFit="cover"
            transition={1000}
            alt={`Logo de ${place.name}.`}
            style={styles.logo}
          />
        )}
        <Text variant="headlineLarge" style={{ textAlign: 'center' }}>
          {place.name}
        </Text>
      </View>
      <Image
        source={place.photo}
        contentFit="cover"
        transition={1000}
        alt={`Foto de ${place.name}.`}
        style={{ height: 200 }}
      />
      <List.Section>
        <List.Subheader>Promoções</List.Subheader>
        {place.offers?.map((offer, i, offers) => (
          <View key={offer.id} style={{ marginLeft: 20, marginRight: 5 }}>
            <Offer offer={offer} pending={pending} onToggle={toggleApplied} />
            {i < offers.length - 1 && <Divider />}
          </View>
        ))}
      </List.Section>
      <List.Section>
        {place.locations?.map((location) => (
          <Location
            key={location.id}
            location={location}
            place={place}
            pending={pending}
            onToggle={toggleApplied}
          />
        ))}
      </List.Section>
      {place.description && (
        <Text variant="bodyMedium" style={{ marginHorizontal: 20 }}>
          {place.description}
        </Text>
      )}

      <SubscriptionDialog
        visible={authDialog}
        onDismiss={() => setAuthDialog(false)}
        onSubscribe={() => router.push('/onboard/onboard-call')}
      />
      <SubscriptionDialog
        visible={subscriptionDialog}
        onDismiss={() => setSubscriptionDialog(false)}
        onSubscribe={() => router.push('/onboard/onboard-apply')}
      />
    </ScrollView>
  );
};

const useStyles = () =>
  StyleSheet.create({
    header: { alignItems: 'center', margin: 20 },
    logo: { width: 100, height: 100, borderRadius: 50 },
    promoItemContainer: {
      marginLeft: 20,
      marginRight: 5,
    },
    promoItem: {},
  });

interface OfferProps {
  offer: OfferModel;
  /** The apply/unapply request running, if any. */
  pending?: ApplyRequest;
  onToggle: (offer: OfferModel) => void;
}

const Offer: FC<OfferProps> = memo(({ offer, pending, onToggle }) => {
  const applied =
    pending?.offerId === offer.id ? pending.apply : !!offer.applied;
  return (
    <List.Item
      title={offer.title}
      titleNumberOfLines={3}
      left={() => (
        <Switch
          value={applied}
          disabled={!!pending}
          onValueChange={() => onToggle(offer)}
        />
      )}
    />
  );
});

Offer.displayName = 'Offer';

const Location: FC<
  {
    location: PlaceLocationModel;
    place: PlaceModel;
  } & Omit<OfferProps, 'offer'>
> = memo(({ location, place, pending, onToggle }) => (
  <Card style={{ margin: 10 }} mode="contained">
    <Card.Title
      title={location.name}
      subtitle={`${location.city} - ${location.state}`}
      titleStyle={{ fontWeight: 'bold' }}
    />
    <Card.Content>
      {location.offers?.map((offer, i, offers) => (
        <Fragment key={offer.id}>
          <Offer offer={offer} pending={pending} onToggle={onToggle} />
          {i < offers.length - 1 && <Divider />}
        </Fragment>
      ))}
      <Card style={{ marginBottom: 10 }}>
        <Card.Title title="Endereço:" />
        <Card.Content>
          <Text variant="bodyLarge">{location.address}</Text>
          <Text variant="bodyLarge">
            {location.city} - {location.state}
          </Text>
          <Text variant="bodyLarge">CEP: {location.postalCode}</Text>
        </Card.Content>
      </Card>
      {(location.phone || place.website || location.email) && (
        <Card>
          <Card.Title title="Contato:" />
          <Card.Content>
            {location.phone && (
              <LocationContatctItem
                label={location.phone}
                icon={location.isWhatsapp ? 'whatsapp' : 'phone-dial-outline'}
              />
            )}
            {location.email && (
              <LocationContatctItem label={location.email} icon="at" />
            )}
            {place.website && (
              <LocationContatctItem label={place.website} icon="link" />
            )}
          </Card.Content>
        </Card>
      )}
    </Card.Content>
  </Card>
));

Location.displayName = 'Location';

const LocationContatctItem: FC<{ label: string; icon?: string }> = memo(
  ({ label, icon }) => (
    <View
      style={{
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        marginVertical: 10,
      }}
    >
      {icon && <Icon source={icon} size={20} />}
      <Text variant="bodyLarge">{label}</Text>
    </View>
  ),
);

LocationContatctItem.displayName = 'LocationContatctItem';

const LoadingSkeleton: FC = memo(() => {
  const styles = useStyles();
  return (
    <ScrollView contentContainerStyle={{ marginBottom: 100 }}>
      <View style={{ ...styles.header, gap: 20 }}>
        <SkeletonCircle size={100} />
        <SkeletonText width="80%" height={40} />
      </View>
      <SkeletonText width="100%" height={200} />
      <View style={{ margin: 20 }}>
        <Text variant="bodyMedium">Promoções:</Text>
        {Array.from({ length: 3 }).map((_, i) => (
          <View key={i}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginVertical: 20,
              }}
            >
              <Switch disabled />
              <View style={{ gap: 10, marginLeft: 10 }}>
                <SkeletonText width="90%" height={10} />
                <SkeletonText width="60%" height={10} />
              </View>
            </View>
            {i < 2 && <Divider />}
          </View>
        ))}
      </View>
      <Card style={{ margin: 10 }} mode="contained">
        <View style={{ margin: 20 }}>
          <View style={{ gap: 10 }}>
            <SkeletonText width="40%" height={20} />
            <SkeletonText width="60%" height={10} />
          </View>
          {Array.from({ length: 3 }).map((_, i) => (
            <View key={i}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginVertical: 20,
                }}
              >
                <Switch disabled />
                <View style={{ gap: 10, marginLeft: 10 }}>
                  <SkeletonText width="90%" height={10} />
                  <SkeletonText width="60%" height={10} />
                </View>
              </View>
              {i < 2 && <Divider />}
            </View>
          ))}
        </View>
        <Card style={{ margin: 10 }}>
          <Card.Title title="Endereço:" />
          <Card.Content style={{ gap: 10 }}>
            <SkeletonText width="90%" height={15} />
            <SkeletonText width="60%" height={15} />
            <SkeletonText width="30%" height={10} />
          </Card.Content>
        </Card>
        <Card style={{ margin: 10 }}>
          <Card.Title title="Contato:" />
          <Card.Content style={{ gap: 20 }}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <Icon source="phone-dial-outline" size={20} />
              <SkeletonText width="70%" height={15} />
            </View>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <Icon source="link" size={20} />
              <SkeletonText width="90%" height={15} />
            </View>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <Icon source="at" size={20} />
              <SkeletonText width="95%" height={15} />
            </View>
          </Card.Content>
        </Card>
      </Card>
    </ScrollView>
  );
});

LoadingSkeleton.displayName = 'LoadingSkeleton';

export default PlaceView;
