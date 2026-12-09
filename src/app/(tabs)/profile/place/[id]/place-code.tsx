import { useMutation } from '@tanstack/react-query';
import {
  BarcodeScanningResult,
  CameraView,
  PermissionStatus,
  useCameraPermissions,
} from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { FC, ReactNode, useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Linking, StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ActivityIndicator, Button, Icon, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import CodeInput from '@/components/form/code-input';
import Dialog from '@/components/ui/dialog';
import useAppTheme from '@/hooks/use-app-theme';
import { CustomerOfferValidationModel } from '@/models/customer-offer.model';
import CustomerOfferService, {
  describeCodeValidationError,
} from '@/services/customer-offer.service';
import { HttpError } from '@/services/http.service';
import ToastService from '@/services/toast.service';
import { DefaultTheme } from '@/types';

const CODE_LENGTH = 6;
// the customer's QR code holds the same 6 digits shown under it
const CODE_PATTERN = /^\d{6}$/;
// a QR code left in view is scanned many times a second: report it once in a while
const INVALID_QR_COOLDOWN_MS = 3000;

interface CodeForm {
  code: string;
}

type Result =
  | { kind: 'success'; data: CustomerOfferValidationModel }
  | { kind: 'error'; title: string; message: string; keepCode: boolean };

const PlaceCode: FC = () => {
  const theme = useAppTheme();
  const styles = useStyles(theme);
  const { id } = useLocalSearchParams<{ id: string }>();

  const { control, handleSubmit, setValue, resetField } = useForm<CodeForm>({
    defaultValues: { code: '' },
  });
  const code = useWatch({ control, name: 'code' });

  // shown until dismissed, and nothing is sent meanwhile
  const [result, setResult] = useState<Result | null>(null);
  // set synchronously: the scanner reports a code again before the next render
  const lockRef = useRef(false);
  // the customer's screen keeps showing a code for the rest of its minute,
  // so scanning it again would only repeat its answer
  const answeredRef = useRef<string | null>(null);
  const invalidQrRef = useRef<{ data: string; at: number } | null>(null);

  const validate = useMutation({
    mutationFn: (value: string) => CustomerOfferService.validate(id, value),
    onSuccess: (data, value) => {
      answeredRef.current = value;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setResult({ kind: 'success', data });
    },
    onError: (error, value) => {
      const description = describeCodeValidationError(error);
      // session expired: the sign-in sheet opens over this screen
      if (!description) {
        lockRef.current = false;
        return;
      }
      // the API answered: sending the same code again gets the same answer
      const isAnswered = error instanceof HttpError && error.status < 500;
      if (isAnswered) answeredRef.current = value;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setResult({ kind: 'error', ...description, keepCode: !isAnswered });
    },
  });

  const isLocked = validate.isPending || result !== null;

  const submit = (value: string) => {
    if (lockRef.current) return;
    lockRef.current = true;
    validate.mutate(value);
  };

  const handleScan = ({ data }: BarcodeScanningResult) => {
    if (lockRef.current) return;
    const scanned = data.trim();

    if (!CODE_PATTERN.test(scanned)) {
      const now = Date.now();
      const last = invalidQrRef.current;
      if (last?.data === scanned && now - last.at < INVALID_QR_COOLDOWN_MS) {
        return;
      }
      invalidQrRef.current = { data: scanned, at: now };
      ToastService.warn(
        'QR Code inválido',
        'Use o QR Code da promoção do cliente.',
      );
      return;
    }
    if (scanned === answeredRef.current) return;

    setValue('code', scanned);
    submit(scanned);
  };

  const dismiss = () => {
    if (result?.kind !== 'error' || !result.keepCode) resetField('code');
    setResult(null);
    lockRef.current = false;
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
      <KeyboardAwareScrollView
        bottomOffset={20}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Scanner
          isPaused={isLocked}
          isPending={validate.isPending}
          onScan={handleScan}
        />
        <Text variant="bodyLarge" style={styles.hint}>
          Aponte a câmera para o QR Code do cliente
        </Text>
        <Text variant="bodyMedium" style={styles.hint}>
          ou digite o código de {CODE_LENGTH} números:
        </Text>
        <CodeInput
          name="code"
          control={control}
          cellCount={CODE_LENGTH}
          editable={!isLocked}
          onFulfill={submit}
          testID="place-code-input"
        />
      </KeyboardAwareScrollView>
      <View style={styles.buttons}>
        <Button
          mode="contained"
          icon="check-decagram-outline"
          onPress={() => handleSubmit(({ code: typed }) => submit(typed))()}
          loading={validate.isPending}
          disabled={code.length < CODE_LENGTH || isLocked}
        >
          Validar
        </Button>
      </View>
      {result?.kind === 'success' && (
        <Dialog
          visible
          onDismiss={dismiss}
          mode="success"
          title="Código validado!"
          message={<Validation data={result.data} />}
          actions={[
            { label: 'Próximo código', isPrimary: true, callback: dismiss },
          ]}
        />
      )}
      {result?.kind === 'error' && (
        <Dialog
          visible
          onDismiss={dismiss}
          mode="danger"
          title={result.title}
          message={result.message}
          actions={[{ label: 'Entendi', isPrimary: true, callback: dismiss }]}
        />
      )}
    </SafeAreaView>
  );
};

interface ScannerProps {
  /** No scans while a code is sent or its answer is shown. */
  isPaused: boolean;
  isPending: boolean;
  onScan: (result: BarcodeScanningResult) => void;
}

const Scanner: FC<ScannerProps> = ({ isPaused, isPending, onScan }) => {
  const theme = useAppTheme();
  const styles = useStyles(theme);
  // one camera preview at a time: it stops when another screen is on top
  const isFocused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();

  const isUndetermined =
    permission?.status === PermissionStatus.UNDETERMINED &&
    permission.canAskAgain;

  useEffect(() => {
    if (isFocused && isUndetermined) requestPermission();
  }, [isFocused, isUndetermined, requestPermission]);

  if (!permission || isUndetermined) {
    return (
      <View style={[styles.frame, styles.centered]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.frame, styles.centered, styles.permission]}>
        <Icon
          source="camera-off-outline"
          size={40}
          color={theme.colors.onSurfaceVariant}
        />
        {permission.canAskAgain ? (
          <>
            <ScannerMessage>
              Permita o acesso à câmera para ler o QR Code do cliente.
            </ScannerMessage>
            <Button mode="contained" icon="camera" onPress={requestPermission}>
              Permitir câmera
            </Button>
          </>
        ) : (
          <>
            <ScannerMessage>
              O acesso à câmera foi negado. Libere nas configurações para ler o
              QR Code, ou digite o código abaixo.
            </ScannerMessage>
            <Button
              mode="contained"
              icon="cog-outline"
              onPress={() => Linking.openSettings()}
            >
              Abrir configurações
            </Button>
          </>
        )}
      </View>
    );
  }

  return (
    <View style={styles.frame}>
      {isFocused && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={isPaused ? undefined : onScan}
        />
      )}
      {isPaused && (
        <View style={[StyleSheet.absoluteFill, styles.paused]}>
          {isPending && <ActivityIndicator color="white" size="large" />}
        </View>
      )}
    </View>
  );
};

const ScannerMessage: FC<{ children: ReactNode }> = ({ children }) => {
  const theme = useAppTheme();
  return (
    <Text
      variant="bodyMedium"
      style={{ textAlign: 'center', color: theme.colors.onSurfaceVariant }}
    >
      {children}
    </Text>
  );
};

/** What the owner checks before giving the discount. */
const Validation: FC<{ data: CustomerOfferValidationModel }> = ({
  data: { customer, offer },
}) => {
  const theme = useAppTheme();
  const color = theme.colors.onSuccessContainer;
  const rows: [string, string][] = [
    ['Cliente', customer.name],
    ['Promoção', offer.title],
  ];
  if (offer.discount != null) {
    rows.push(['Desconto', `${offer.discount.toLocaleString('pt-BR')}%`]);
  }
  if (offer.location) {
    const { name, city, state } = offer.location;
    rows.push(['Unidade', `${name} | ${city} - ${state}`]);
  }

  return (
    <View style={{ gap: 8 }}>
      {rows.map(([label, value]) => (
        <Text key={label} variant="bodyLarge" style={{ color }}>
          <Text style={{ color, fontWeight: 'bold' }}>{label}: </Text>
          {value}
        </Text>
      ))}
    </View>
  );
};

const useStyles = (theme: DefaultTheme) =>
  StyleSheet.create({
    container: {
      flexGrow: 1,
      padding: 16,
      gap: 16,
    },
    frame: {
      width: '100%',
      maxWidth: 320,
      aspectRatio: 1,
      alignSelf: 'center',
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: theme.colors.surfaceVariant,
    },
    centered: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    permission: {
      gap: 16,
      padding: 24,
    },
    paused: {
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    hint: {
      textAlign: 'center',
      color: theme.colors.onSurfaceVariant,
    },
    buttons: {
      padding: 16,
    },
  });

export default PlaceCode;
