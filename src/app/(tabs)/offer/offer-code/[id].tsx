import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FC, memo, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import {
  ActivityIndicator,
  Avatar,
  Button,
  Text,
  useTheme,
} from 'react-native-paper';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import Dialog from '@/components/ui/dialog';
import SkeletonCircle from '@/components/ui/skeleton/skeleton-circle';
import SkeletonText from '@/components/ui/skeleton/skeleton-text';
import { extractInitials, formatCountdown } from '@/helpers';
import { useCountdownTo } from '@/hooks/use-countdown';
import { customerOffersQuery } from '@/hooks/use-customer-offers';
import { useSubscription } from '@/hooks/use-subscription';
import CustomerOfferService from '@/services/customer-offer.service';
import { isHttpStatus } from '@/services/http.service';
import { SessionExpiredError } from '@/services/session.service';
import ToastService from '@/services/toast.service';

/** How long the API keeps a code valid. */
const CODE_TTL_MS = 60_000;

/** Pause before asking again when the API still answers with the expired code. */
const SAME_CODE_RETRY_MS = 1_000;

/** `QRCode`'s default size, kept by the loader that takes its place. */
const QR_SIZE = 100;

/** Tells the customer why the sheet is closing. */
const notifyClosingError = (error: Error) => {
  if (isHttpStatus(error, 409)) {
    ToastService.success('Promoção utilizada!');
  } else if (isHttpStatus(error, 400) && error.code === 'OFFER_NOT_AVAILABLE') {
    ToastService.warn(
      'Promoção indisponível',
      'Essa promoção não está mais disponível.',
    );
  } else if (isHttpStatus(error, 404)) {
    ToastService.warn(
      'Promoção não encontrada',
      'Você não participa mais dessa promoção.',
    );
  } else {
    ToastService.error(
      'Erro ao gerar o código!',
      'Verifique sua conexão e tente novamente.',
    );
    console.error(error);
  }
};

const OfferCode: FC = () => {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { setStatus } = useSubscription();
  const [paymentDialogDismissed, setPaymentDialogDismissed] = useState(false);

  const { data, dataUpdatedAt, error, isFetching, refetch } = useQuery({
    queryKey: ['customer-offer-code', id],
    queryFn: () => CustomerOfferService.getCode(id),
    retry: false,
    // a code is good for a minute only: always requested, never cached
    staleTime: 0,
    gcTime: 0,
  });

  // when the code ends by this device's clock, at most a minute after it
  // arrived, in case the clock runs behind the server's
  const endsAt = data
    ? Math.min(Date.parse(data.expiresAt), dataUpdatedAt + CODE_TTL_MS)
    : undefined;
  const { remaining, isDone } = useCountdownTo(endsAt);
  const secondsLeft = remaining ?? 0;

  // the code expired: draw a new one, without closing the sheet
  const expiredCode = useRef<string | null>(null);
  useEffect(() => {
    if (!data || !isDone || isFetching || error) return;
    // the same code back means this device's clock runs ahead of the server's:
    // the code is still live there, so ask again after a pause, not in a loop
    const delay = expiredCode.current === data.code ? SAME_CODE_RETRY_MS : 0;
    expiredCode.current = data.code;
    const timer = setTimeout(() => void refetch(), delay);
    return () => clearTimeout(timer);
  }, [data, isDone, isFetching, error, refetch]);

  // on opening or on a new code: the subscription isn't active
  const paymentRequired = isHttpStatus(error, 402);
  const paymentDialog = paymentRequired && !paymentDialogDismissed;

  useEffect(() => {
    if (paymentRequired) setStatus('pending');
  }, [paymentRequired, setStatus]);

  useEffect(() => {
    // the app-wide session expired flow opens the sign-in sheet on top,
    // which going back would close
    if (!error || error instanceof SessionExpiredError) return;
    if (isHttpStatus(error, 402)) return;
    notifyClosingError(error);
    router.back();
  }, [error, router]);

  // however the sheet closes, the list catches up: the code may have been used
  useEffect(
    () => () => {
      queryClient.invalidateQueries({ queryKey: customerOffersQuery.queryKey });
    },
    [queryClient],
  );

  const closePaymentDialog = () => {
    setPaymentDialogDismissed(true);
    router.back();
  };

  const paymentRequiredDialog = (
    <Dialog
      visible={paymentDialog}
      onDismiss={closePaymentDialog}
      title="Ops! Tem algum problema com a sua assinatura!"
      message="Não foi possível carregar o código. Sua assinatura pode estar com pagamento pendente."
      mode="warning"
      actions={[
        { label: 'Cancelar', callback: closePaymentDialog },
        {
          label: 'Regularizar',
          isPrimary: true,
          callback: () => {
            setPaymentDialogDismissed(true);
            router.replace('/onboard/onboard-apply');
          },
        },
      ]}
    />
  );

  if (!data) {
    return (
      <>
        <LoadingSkeleton />
        {paymentRequiredDialog}
      </>
    );
  }

  const { code, offer } = data;

  return (
    <SafeAreaView
      style={{
        gap: 10,
        margin: 20,
        alignItems: 'center',
      }}
    >
      {offer.place?.logo ? (
        <Image
          source={offer.place?.logo}
          contentFit="cover"
          transition={1000}
          alt={`Logo de ${offer.place?.name}`}
          style={{
            width: 80,
            height: 80,
            borderRadius: 50,
            alignSelf: 'center',
          }}
        />
      ) : (
        <Avatar.Text size={80} label={extractInitials(offer.place?.name)} />
      )}
      <View>
        <Text variant="headlineMedium" style={{ textAlign: 'center' }}>
          {offer.place?.name}
        </Text>
        {offer.location && (
          <>
            <Text variant="titleMedium" style={{ textAlign: 'center' }}>
              {offer.location.name}
            </Text>
            <Text variant="titleMedium" style={{ textAlign: 'center' }}>
              {`${offer.location.city} - ${offer.location.state}`}
            </Text>
          </>
        )}
      </View>
      <Text
        variant="titleMedium"
        style={{ marginVertical: 30, fontWeight: 'bold', textAlign: 'center' }}
      >
        {offer.title}
      </Text>
      <Text variant="labelMedium">
        Mostre esse código para validar a promoção:
      </Text>
      {secondsLeft > 0 ? (
        <>
          <QRCode value={code} size={QR_SIZE} />
          <Text variant="headlineLarge">{code}</Text>
          <Text variant="labelMedium" style={{ color: theme.colors.outline }}>
            Válido por {formatCountdown(secondsLeft)}
          </Text>
        </>
      ) : (
        <>
          <View
            style={{
              width: QR_SIZE,
              height: QR_SIZE,
              justifyContent: 'center',
            }}
          >
            <ActivityIndicator />
          </View>
          <Text variant="labelMedium" style={{ color: theme.colors.outline }}>
            Gerando novo código…
          </Text>
        </>
      )}
      {offer.location && (
        <Text
          variant="labelMedium"
          style={{
            fontStyle: 'italic',
            textAlign: 'center',
            width: '100%',
            backgroundColor: theme.colors.surfaceVariant,
            padding: 10,
            borderRadius: 5,
          }}
        >
          <Text style={{ fontWeight: 'bold' }}>Atenção: </Text>
          <Text>promoção valida apenas em </Text>
          <Text style={{ fontWeight: 'bold', color: theme.colors.tertiary }}>
            {`${offer.location.name} (${offer.location.city} - ${offer.location.state})`}
          </Text>
        </Text>
      )}
      <Button
        mode="contained"
        style={{ marginTop: 50 }}
        onPress={() => router.back()}
        icon="check-bold"
      >
        Pronto!
      </Button>
      {paymentRequiredDialog}
    </SafeAreaView>
  );
};

const LoadingSkeleton: FC = memo(() => {
  const theme = useTheme();
  return (
    <SafeAreaView
      style={{
        gap: 20,
        margin: 20,
        alignItems: 'center',
      }}
    >
      <SkeletonCircle size={80} />
      <SkeletonText width={200} height={40} />
      <View style={{ marginVertical: 30, gap: 10 }}>
        <SkeletonText width="100%" height={10} />
        <SkeletonText width="80%" height={10} />
        <SkeletonText width="60%" height={10} />
      </View>
      <Text
        variant="labelMedium"
        selectionColor="red"
        style={{ color: theme.colors.outline }}
      >
        Mostre esse código para validar a promoção:
      </Text>
      <SkeletonText width={QR_SIZE} height={QR_SIZE} />
      <SkeletonText width={120} height={30} />
      <Button
        mode="contained"
        style={{ marginTop: 50 }}
        icon="check-bold"
        disabled
      >
        Pronto!
      </Button>
    </SafeAreaView>
  );
});

LoadingSkeleton.displayName = 'LoadingSkeleton';

export default OfferCode;
