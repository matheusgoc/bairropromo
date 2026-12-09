import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Burnt from 'burnt';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { FC, Fragment, memo, useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Divider,
  FAB,
  Icon,
  IconButton,
  List,
  Text,
  TouchableRipple,
} from 'react-native-paper';

import Dialog from '@/components/ui/dialog';
import PlaceErrorState from '@/components/ui/place-error-state';
import PlaceReviewDialog from '@/components/ui/place-review-dialog';
import PlaceStatusBadge from '@/components/ui/place-status-badge';
import SkeletonCircle from '@/components/ui/skeleton/skeleton-circle';
import SkeletonText from '@/components/ui/skeleton/skeleton-text';
import useAppTheme from '@/hooks/use-app-theme';
import usePlaceImageUpload from '@/hooks/use-place-image-upload';
import { profileSummaryQuery, useProfile } from '@/hooks/use-profile';
import OfferModel from '@/models/offer.model';
import PlaceLocationModel from '@/models/place-location.model';
import PlaceModel, { PlaceStatus } from '@/models/place.model';
import { HttpError, retryUnlessClientError } from '@/services/http.service';
import PlaceService from '@/services/place.service';
import ToastService from '@/services/toast.service';
import { DefaultTheme } from '@/types';

const PlaceView: FC = () => {
  const { colors } = useAppTheme();
  const styles = useStyles(colors);

  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [fabOpen, setFabOpen] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [confirmDialogVisible, setConfirmDialogVisible] = useState(false);
  const [notApprovedDialogVisible, setNotApprovedDialogVisible] =
    useState(false);
  const [reviewDialogVisible, setReviewDialogVisible] = useState(false);

  const { data: profile } = useProfile();
  const isAdmin = profile?.role === 'admin';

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

  const handleUploadError = useCallback((e: Error) => {
    if (e.message === 'permission_denied') {
      ToastService.error('Permissão negada!', 'Habilite nas configurações.');
    } else if (e.message === 'unsupported_type') {
      ToastService.error('Formato não suportado!', 'Use JPG, PNG ou WEBP.');
    } else {
      ToastService.error('Erro ao enviar imagem!', 'Tente novamente.');
    }
  }, []);

  const {
    pendingUri: pendingLogo,
    isUploading: isUploadingLogo,
    pick: pickLogo,
  } = usePlaceImageUpload({
    placeId: id,
    type: 'logo',
    onError: handleUploadError,
    onSuccess: () => {
      ToastService.success('Logo atualizada!');
    },
  });

  const {
    pendingUri: pendingPhoto,
    isUploading: isUploadingPhoto,
    pick: pickPhoto,
  } = usePlaceImageUpload({
    placeId: id,
    type: 'photo',
    onError: handleUploadError,
    onSuccess: () => {
      ToastService.success('Foto atualizada!');
    },
  });

  const handleRefresh = useCallback(async () => {
    const { isError } = await refetch();
    // Stale data stays on screen, so let the user know the refresh failed.
    if (isError) ToastService.error('Erro ao atualizar o local!');
  }, [refetch]);

  const togglePublished = useCallback(async () => {
    if (!place) return;
    setIsToggling(true);
    try {
      if (place.published) {
        await PlaceService.unpublish(id);
        Burnt.toast({ title: 'Publicação do local desativada!' });
      } else {
        await PlaceService.publish(id);
        Burnt.toast({ title: 'Local publicado!' });
      }
      queryClient.invalidateQueries({ queryKey: ['places'] });
      queryClient.invalidateQueries({ queryKey: profileSummaryQuery.queryKey });
      await queryClient.invalidateQueries({ queryKey: ['place', id] });
      setIsToggling(false);
    } catch (e) {
      setIsToggling(false);
      if (
        e instanceof HttpError &&
        e.status === 400 &&
        e.code === 'PLACE_NOT_APPROVED'
      ) {
        setNotApprovedDialogVisible(true);
        return;
      }
      ToastService.error('Erro ao atualizar publicação!');
      console.error(e);
    }
  }, [place, queryClient, id]);

  const handleTogglePublished = useCallback(() => {
    setConfirmDialogVisible(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const editPlace = () => {
    router.navigate({
      pathname: '../[id]/place-form',
      params: { id },
    });
  };

  const editOwners = () => {
    router.navigate({
      pathname: '../[id]/place-owner',
      params: { id },
    });
  };

  const editLocations = () => {
    router.navigate({
      pathname: '../[id]/location/location-list',
      params: { id },
    });
  };

  const editOffers = () => {
    router.navigate({
      pathname: '../[id]/offer/offer-list',
      params: { id },
    });
  };

  const validateCode = () => {
    router.navigate({
      pathname: '../[id]/place-code',
      params: { id },
    });
  };

  const editLogo = pickLogo;

  const editPhoto = pickPhoto;

  if (isPending) return <LoadingSkeleton />;

  if (!place) {
    return (
      <PlaceErrorState
        error={error}
        isRetrying={isRefetching}
        onRetry={() => refetch()}
        fallbackHref="/profile/place/place-list"
      />
    );
  }

  // A pending (not yet approved) upload takes precedence over the live image.
  const logo = place.draftLogo || place.logo;
  const photo = place.draftPhoto || place.photo;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        refreshControl={
          <RefreshControl onRefresh={handleRefresh} refreshing={isRefetching} />
        }
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        <View style={styles.header}>
          {logo || pendingLogo ? (
            <View style={styles.logoContainer}>
              <Image
                source={pendingLogo ?? logo}
                contentFit="cover"
                transition={1000}
                alt={`Logo de ${place.name}.`}
                style={styles.logo}
              />
              {isUploadingLogo && (
                <View style={styles.uploadOverlayRound}>
                  <ActivityIndicator color="white" />
                </View>
              )}
              <IconButton
                icon="image-edit"
                size={20}
                mode="contained"
                disabled={isUploadingLogo}
                onPress={editLogo}
                style={styles.logoBadge}
              />
            </View>
          ) : (
            <IconButton
              icon="image-plus-outline"
              size={36}
              mode="contained"
              disabled={isUploadingLogo}
              onPress={editLogo}
              style={styles.logo}
            />
          )}
          <Text variant="headlineLarge" style={{ textAlign: 'center' }}>
            {place.name}
          </Text>
        </View>
        {photo || pendingPhoto ? (
          <View>
            <Image
              source={pendingPhoto ?? photo}
              contentFit="cover"
              transition={1000}
              alt={`Foto de ${place.name}.`}
              style={{ height: 200 }}
            />
            {isUploadingPhoto && (
              <View style={styles.uploadOverlay}>
                <ActivityIndicator color="white" size="large" />
              </View>
            )}
            <IconButton
              icon="image-edit"
              size={30}
              mode="contained"
              disabled={isUploadingPhoto}
              onPress={editPhoto}
              style={styles.photoBadge}
            />
          </View>
        ) : (
          <TouchableRipple
            onPress={editPhoto}
            disabled={isUploadingPhoto}
            style={[
              styles.photoPlaceholder,
              { backgroundColor: colors.surfaceVariant },
            ]}
          >
            <IconButton icon="image-plus-outline" size={48} mode="contained" />
          </TouchableRipple>
        )}
        <View style={styles.statusContainer}>
          {![PlaceStatus.ACTIVE, PlaceStatus.DRAFT].includes(place.status) && (
            <PlaceStatusBadge status={place.status} />
          )}
          <Chip
            icon={place.published ? 'store-check-outline' : 'store-off-outline'}
            onPress={handleTogglePublished}
            disabled={isToggling || isRefetching}
            mode="outlined"
            style={{
              borderColor: place.published ? colors.success : colors.error,
            }}
            selectedColor={place.published ? colors.success : colors.error}
          >
            {place.published ? 'Publicado' : 'Não Publicado'}
          </Chip>
        </View>
        {place.reason && (
          <Card mode="contained" style={styles.reasonContainer}>
            <Card.Content>
              <Text
                variant="bodyMedium"
                style={{ color: colors.onWarningContainer }}
              >
                {place.reason}
              </Text>
            </Card.Content>
          </Card>
        )}
        <List.Section>
          <List.Subheader>Promoções</List.Subheader>
          {place.published && ( // the API only accepts codes while the place is published
            <Button
              mode="contained"
              icon="qrcode-scan"
              onPress={validateCode}
              style={{ marginHorizontal: 20, marginTop: 10 }}
            >
              Validar Código
            </Button>
          )}
          {place.offers?.length ? (
            place.offers.map((offer, i, offers) => (
              <View key={offer.id} style={{ marginLeft: 20, marginRight: 5 }}>
                <Offer offer={offer} />
                {i < offers.length - 1 && <Divider />}
              </View>
            ))
          ) : (
            <OfferListEmptyState id={id} />
          )}
        </List.Section>
        <List.Section>
          <List.Subheader>Unidades</List.Subheader>
          {place.locations?.length ? (
            place.locations.map((location) => (
              <Location key={location.id} location={location} place={place} />
            ))
          ) : (
            <LocationListEmptyState id={id} />
          )}
        </List.Section>
        {place.description && (
          <Text variant="bodyMedium" style={{ marginHorizontal: 20 }}>
            {place.description}
          </Text>
        )}
        {isAdmin && (
          <Button
            mode="contained-tonal"
            disabled={
              isToggling || isRefetching || isUploadingLogo || isUploadingPhoto
            }
            onPress={() => setReviewDialogVisible(true)}
            icon="clipboard-check-outline"
            style={{ marginHorizontal: 20, marginTop: 20 }}
          >
            Revisar Local
          </Button>
        )}
        <Button
          mode="contained"
          loading={isToggling || isRefetching}
          disabled={isToggling || isRefetching}
          onPress={handleTogglePublished}
          buttonColor={colors.error}
          icon={place.published ? 'store-off-outline' : 'store-check-outline'}
          style={{ margin: 20 }}
        >
          {place.published ? 'Desativar Publicação' : 'Publicar'}
        </Button>
      </ScrollView>
      <FAB.Group
        open={fabOpen}
        visible
        icon={fabOpen ? 'close' : 'pencil'}
        onStateChange={({ open }) => setFabOpen(open)}
        actions={[
          {
            icon: 'store-edit-outline',
            label: 'Editar Local',
            onPress: editPlace,
          },
          {
            icon: 'map-marker-multiple-outline',
            label: 'Editar Unidades',
            onPress: editLocations,
          },
          {
            icon: 'tag-edit-outline',
            label: 'Editar Ofertas',
            onPress: editOffers,
          },
          {
            icon: 'account-group',
            label: 'Associar Membros',
            onPress: editOwners,
          },
        ]}
      />
      <Dialog
        visible={confirmDialogVisible}
        onDismiss={() => setConfirmDialogVisible(false)}
        title={place.published ? 'Desativar Publicação' : 'Publicar'}
        mode="danger"
        message={
          place.published
            ? `Tem certeza que deseja desativar a publicação do local ${place.name}?`
            : `Tem certeza que deseja publicar o local ${place.name}?`
        }
        actions={[
          {
            label: 'Não',
            callback: () => setConfirmDialogVisible(false),
          },
          {
            label: 'Sim',
            isPrimary: true,
            callback: () => {
              setConfirmDialogVisible(false);
              togglePublished();
            },
          },
        ]}
      />
      <Dialog
        visible={notApprovedDialogVisible}
        onDismiss={() => setNotApprovedDialogVisible(false)}
        title="Local em análise"
        mode="danger"
        message={`As alterações de ${place.name} estão em análise e precisam ser aprovadas antes de ser publicado.`}
        actions={[
          {
            label: 'Entendi',
            isPrimary: true,
            callback: () => setNotApprovedDialogVisible(false),
          },
        ]}
      />
      {isAdmin && (
        <PlaceReviewDialog
          place={place}
          visible={reviewDialogVisible}
          onDismiss={() => setReviewDialogVisible(false)}
        />
      )}
    </View>
  );
};

const useStyles = (colors?: DefaultTheme['colors']) =>
  StyleSheet.create({
    header: { alignItems: 'center', margin: 20 },
    logo: { width: 100, height: 100, borderRadius: 50 },
    logoContainer: { width: 100, height: 100 },
    logoBadge: { position: 'absolute', bottom: -4, right: -4, margin: 0 },
    photoBadge: { position: 'absolute', bottom: 8, right: 8, margin: 0 },
    photoPlaceholder: {
      height: 200,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statusContainer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    reasonContainer: {
      marginHorizontal: 16,
      marginBottom: 8,
      backgroundColor: colors?.warningContainer,
    },
    uploadOverlay: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    uploadOverlayRound: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 50,
    },
  });

const OfferListEmptyState: FC<{ id: string; isLocation?: boolean }> = memo(
  ({ id, isLocation }) => {
    const addOffer = () => {
      router.navigate({
        pathname: '../[id]/offer/[offerId]/offer-form',
        params: { id, offerId: 'new' },
      });
    };
    return (
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 20 }}>
        <Text variant="bodyMedium">
          Nenhuma oferta cadastrada{isLocation ? ' neste local' : ''}!
        </Text>
        <Button mode="contained" icon="tag-edit-outline" onPress={addOffer}>
          Adicionar Oferta
        </Button>
      </View>
    );
  },
);

OfferListEmptyState.displayName = 'OfferListEmptyState';

const LocationListEmptyState: FC<{ id: string }> = memo(({ id }) => {
  const addLocation = () => {
    router.navigate({
      pathname: '../[id]/location/[locationId]/location-form',
      params: { id, locationId: 'new' },
    });
  };
  return (
    <View style={{ alignItems: 'center', gap: 12, paddingVertical: 20 }}>
      <Text variant="bodyMedium">Nenhuma unidade cadastrada!</Text>
      <Button
        mode="contained"
        icon="map-marker-multiple-outline"
        onPress={addLocation}
      >
        Adicionar Unidade
      </Button>
    </View>
  );
});

LocationListEmptyState.displayName = 'LocationListEmptyState';

const Offer: FC<{ offer: OfferModel }> = memo(({ offer }) => (
  <List.Item
    title={offer.title}
    titleNumberOfLines={3}
    left={() => <List.Icon icon="circle-medium" />}
  />
));

Offer.displayName = 'Offer';

const Location: FC<{ location: PlaceLocationModel; place: PlaceModel }> = memo(
  ({ location, place }) => (
    <Card style={{ margin: 10 }} mode="contained">
      <Card.Title
        title={location.name}
        subtitle={`${location.city} - ${location.state}`}
        titleStyle={{ fontWeight: 'bold' }}
      />
      <Card.Content>
        {location.offers?.map((offer, i, offers) => (
          <Fragment key={offer.id}>
            <Offer offer={offer} />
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
  ),
);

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
        <Text variant="bodyMedium">Promoções</Text>
        {Array.from({ length: 3 }).map((_, i) => (
          <View key={i}>
            <View style={{ gap: 10, marginVertical: 20 }}>
              <SkeletonText width="90%" height={10} />
              <SkeletonText width="60%" height={10} />
            </View>
            {i < 2 && <Divider />}
          </View>
        ))}
      </View>
      <Text variant="bodyMedium" style={{ marginLeft: 20 }}>
        Unidades
      </Text>
      <Card style={{ margin: 10 }} mode="contained">
        <View style={{ margin: 20 }}>
          <View style={{ gap: 10 }}>
            <SkeletonText width="40%" height={20} />
            <SkeletonText width="60%" height={10} />
          </View>
          {Array.from({ length: 3 }).map((_, i) => (
            <View key={i}>
              <View style={{ gap: 10, marginVertical: 20 }}>
                <SkeletonText width="90%" height={10} />
                <SkeletonText width="60%" height={10} />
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
