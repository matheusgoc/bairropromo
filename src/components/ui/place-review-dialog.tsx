import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FC } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { Text } from 'react-native-paper';

import Switch from '@/components/form/switch';
import TextInput from '@/components/form/text-input';
import Dialog from '@/components/ui/dialog';
import OptionCard from '@/components/ui/option-card';
import useAppTheme from '@/hooks/use-app-theme';
import { profileSummaryQuery } from '@/hooks/use-profile';
import PlaceModel from '@/models/place.model';
import { HttpError } from '@/services/http.service';
import PlaceService from '@/services/place.service';
import ToastService from '@/services/toast.service';
import { DefaultTheme } from '@/types';

interface Props {
  place: PlaceModel;
  visible: boolean;
  onDismiss: () => void;
}

interface ReviewForm {
  decision: 'approve' | 'deny' | null;
  reason: string;
  blocked: boolean;
}

// Room for the dialog's title, actions and margins around the scrollable content
const DIALOG_CHROME_HEIGHT = 260;

const changedImagesMessage = ({ draftPhoto, draftLogo }: PlaceModel) => {
  if (draftPhoto && draftLogo) return 'A foto e a logo foram alteradas.';
  if (draftPhoto) return 'A foto foi alterada.';
  if (draftLogo) return 'A logo foi alterada.';
  return null;
};

const successMessage = ({ decision, blocked }: ReviewForm) => {
  if (decision === 'approve') return 'Local aprovado!';
  return blocked ? 'Local bloqueado!' : 'Local negado!';
};

const PlaceReviewDialog: FC<Props> = ({ place, visible, onDismiss }) => {
  const { colors } = useAppTheme();
  const styles = useStyles(colors);
  const queryClient = useQueryClient();

  // The dialog's portal is mounted outside KeyboardProvider, so the keyboard
  // is avoided from here instead of with a keyboard-aware view inside it.
  const keyboardHeight = useKeyboardState((state) =>
    state.isVisible ? state.height : 0,
  );
  const { height: windowHeight } = useWindowDimensions();

  const { control, handleSubmit, reset } = useForm<ReviewForm>({
    defaultValues: { decision: null, reason: '', blocked: false },
  });
  const decision = useWatch({ control, name: 'decision' });

  const close = () => {
    onDismiss();
    reset();
  };

  const { mutate, isPending } = useMutation({
    mutationFn: ({ decision, reason, blocked }: ReviewForm) =>
      decision === 'approve'
        ? PlaceService.approve(place)
        : PlaceService.deny(place, { reason, blocked }),
    onSuccess: (_place, review) => {
      ToastService.success(successMessage(review));
      close();
    },
    // The dialog stays open, so the reason isn't lost and it can be retried.
    onError: (e) => {
      if (e instanceof HttpError && e.code === 'DRAFT_IMAGE_NOT_UPLOADED') {
        ToastService.error(
          'Imagem não encontrada!',
          'Peça ao dono para enviá-la novamente.',
        );
      } else if (e instanceof HttpError && e.status === 403) {
        ToastService.error('Apenas um administrador pode revisar o local!');
      } else {
        ToastService.error('Erro ao revisar local!');
        console.error(e);
      }
    },
    // On failure too: some of the review's requests may have succeeded.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['places'] });
      queryClient.invalidateQueries({ queryKey: profileSummaryQuery.queryKey });
      return queryClient.invalidateQueries({ queryKey: ['place', place.id] });
    },
  });

  const changedImages = changedImagesMessage(place);

  return (
    <Dialog
      visible={visible}
      onDismiss={close}
      dismissable={!isPending}
      title="Revisar Local"
      style={keyboardHeight ? { marginBottom: keyboardHeight } : undefined}
      message={
        <ScrollView
          style={{
            maxHeight: windowHeight - keyboardHeight - DIALOG_CHROME_HEIGHT,
          }}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text variant="bodyLarge" style={styles.text}>
            Você aprova as alterações de {place.name} e de suas unidades?
          </Text>
          {changedImages && (
            <Text variant="bodyLarge" style={[styles.text, styles.images]}>
              {changedImages}
            </Text>
          )}
          <Controller
            name="decision"
            control={control}
            rules={{ required: true }}
            render={({ field: { onChange, value } }) => (
              <View style={styles.options}>
                <OptionCard
                  label="Aprovar"
                  selected={value === 'approve'}
                  onPress={() => onChange('approve')}
                />
                <OptionCard
                  label="Negar"
                  selected={value === 'deny'}
                  onPress={() => onChange('deny')}
                />
              </View>
            )}
          />
          {decision === 'deny' && (
            <View>
              <TextInput
                name="reason"
                control={control}
                rules={{
                  validate: (reason) =>
                    !!reason.trim() || 'Motivo é obrigatório',
                }}
                label="Motivo*"
                multiline
                numberOfLines={3}
                disabled={isPending}
                style={styles.input}
              />
              <Switch
                name="blocked"
                control={control}
                label="Bloquear local (desativa a publicação)"
                labelStyle={styles.switchLabel}
                color={colors.error}
                disabled={isPending}
              />
            </View>
          )}
        </ScrollView>
      }
      actions={[
        { label: 'Cancelar', disabled: isPending, callback: close },
        {
          label: 'Confirmar',
          isPrimary: true,
          disabled: !decision || isPending,
          loading: isPending,
          callback: handleSubmit((review) => mutate(review)),
        },
      ]}
    />
  );
};

const useStyles = (colors: DefaultTheme['colors']) =>
  StyleSheet.create({
    content: { gap: 12 },
    text: { color: colors.onPrimaryContainer },
    images: { fontWeight: 'bold' },
    options: { gap: 12 },
    input: { backgroundColor: colors.surface },
    switchLabel: { flex: 1, color: colors.onPrimaryContainer },
  });

export default PlaceReviewDialog;
