import { useState } from 'react';
import { FieldPath, FieldValues } from 'react-hook-form';
import { TextInput as PaperTextInput } from 'react-native-paper';

import TextInput, { FormTextInputProps } from '@/components/form/text-input';

type Props<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
> = Omit<
  FormTextInputProps<TFieldValues, TName>,
  'secureTextEntry' | 'right' | 'mask'
>;

/**
 * Password input, masked until its eye icon is pressed
 *
 * the icon shows what a press does: `eye` reveals, `eye-off` hides;
 * a revealed password is plain text, so the keyboard must not capitalize or correct it
 */
const PasswordInput = <
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>(
  props: Props<TFieldValues, TName>,
) => {
  const [revealed, setRevealed] = useState(false);

  return (
    <TextInput
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      {...props}
      secureTextEntry={!revealed}
      right={
        <PaperTextInput.Icon
          icon={revealed ? 'eye-off' : 'eye'}
          onPress={() => setRevealed((value) => !value)}
          accessibilityLabel={revealed ? 'Ocultar senha' : 'Mostrar senha'}
        />
      }
    />
  );
};

export default PasswordInput;
