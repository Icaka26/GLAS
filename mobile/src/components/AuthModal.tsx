import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { ComponentProps, ReactNode } from "react";
import type { TextInputProps } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { Ionicons } from "@expo/vector-icons";
import { loginWithPassword } from "../services/api";
import { supabase } from "../services/supabase";
import { colors, radii } from "../theme";
import { FlagRule } from "./ui";
import { GlasMascot } from "./GlasMascot";
import { LEGAL_NOTICE_VERSION } from "./LegalInfoModal";

type Props = {
  visible: boolean;
  session: Session | null;
  onClose: () => void;
  onOpenLegal: () => void;
};

type AuthMode = "login" | "signup" | "verify_signup" | "reset" | "verify_reset" | "new_password";
type IconName = ComponentProps<typeof Ionicons>["name"];

type AuthFieldProps = Omit<TextInputProps, "style" | "onFocus" | "onBlur"> & {
  label: string;
  helper?: string;
  icon?: IconName;
  trailing?: ReactNode;
  onFocus?: TextInputProps["onFocus"];
  onBlur?: TextInputProps["onBlur"];
};

function AuthField({ label, helper, icon, trailing, onFocus, onBlur, ...inputProps }: AuthFieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={authStyles.fieldGroup}>
      <Text style={authStyles.fieldLabel}>{label}</Text>
      <View style={[authStyles.inputFrame, focused && authStyles.inputFocused]}>
        {icon ? <Ionicons accessible={false} name={icon} size={17} color={focused ? colors.accent : colors.faint} /> : null}
        <TextInput
          {...inputProps}
          accessibilityLabel={label}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          placeholderTextColor={colors.faint}
          style={[authStyles.input, inputProps.keyboardType === "number-pad" && authStyles.codeInput]}
        />
        {trailing}
      </View>
      {helper ? <Text style={authStyles.fieldHelper}>{helper}</Text> : null}
    </View>
  );
}

function PrimaryAction({
  title,
  busyTitle,
  busy,
  disabled = false,
  onPress,
}: {
  title: string;
  busyTitle: string;
  busy: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const isDisabled = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        authStyles.primaryButton,
        isDisabled && authStyles.primaryButtonDisabled,
        pressed && !isDisabled && authStyles.primaryButtonPressed,
      ]}
    >
      {busy ? <ActivityIndicator color={colors.onAccent} /> : null}
      <Text style={[authStyles.primaryButtonText, isDisabled && authStyles.primaryButtonTextDisabled]}>
        {busy ? busyTitle : title}
      </Text>
    </Pressable>
  );
}

function getScreenCopy(mode: AuthMode, email: string) {
  switch (mode) {
    case "signup":
      return {
        title: "Създайте профил",
        description: "Име, телефон и парола. След това потвърждавате имейла с шестцифрен код.",
      };
    case "verify_signup":
      return {
        title: "Потвърдете имейла",
        description: `Въведете шестцифрения код, изпратен до ${email.trim()}.`,
      };
    case "reset":
      return {
        title: "Възстановете достъпа",
        description: "Ще изпратим еднократен код на имейла ви.",
      };
    case "verify_reset":
      return {
        title: "Проверете кода",
        description: `Въведете кода за възстановяване, изпратен до ${email.trim()}.`,
      };
    case "new_password":
      return {
        title: "Изберете нова парола",
        description: "Използвайте поне осем символа.",
      };
    default:
      return {
        title: "Влезте в профила си",
        description: "Следете изпратените сигнали и техния статус.",
      };
  }
}

export function AuthModal({ visible, session, onClose, onOpenLegal }: Props) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"error" | "success">("error");
  const [busy, setBusy] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || session) return;
    setMode("login");
    setMessage("");
    setPasswordVisible(false);
  }, [visible, session]);

  useEffect(() => {
    if (!visible) {
      entrance.setValue(0);
      return;
    }
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, visible]);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  function showMessage(text: string, kind: "error" | "success" = "error") {
    setMessage(text);
    setMessageKind(kind);
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode);
    setMessage("");
    setCode("");
    setPasswordVisible(false);
    if (nextMode === "signup") setAcceptedLegal(false);
  }

  function beginResendCooldown() {
    setResendSeconds(60);
  }

  async function submitLogin() {
    if (!email.trim() || !password) return;
    setBusy(true);
    setMessage("");
    try {
      if (!supabase) throw new Error("Въведете Supabase URL и anon key в mobile/.env.");
      const sessionTokens = await loginWithPassword(email.trim(), password);
      const { error } = await supabase.auth.setSession(sessionTokens);
      if (error) throw error;
      onClose();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Входът е неуспешен.");
    } finally {
      setBusy(false);
    }
  }

  async function submitSignup() {
    if (!supabase) {
      showMessage("Въведете Supabase URL и anon key в mobile/.env.");
      return;
    }
    if (name.trim().length < 2 || name.trim().length > 100) {
      showMessage("Въведете име с дължина от 2 до 100 знака.");
      return;
    }
    const normalizedPhone = normalizeBulgarianPhone(phone);
    if (!normalizedPhone) {
      showMessage("Въведете валиден български телефонен номер.");
      return;
    }
    if (password.length < 8) {
      showMessage("Паролата трябва да съдържа поне 8 символа.");
      return;
    }
    if (password !== confirmPassword) {
      showMessage("Паролите не съвпадат.");
      return;
    }
    if (!acceptedLegal) {
      showMessage("Прегледайте и приемете условията и известието за поверителност.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: name.trim(),
            phone: normalizedPhone,
            glas_notice_version: LEGAL_NOTICE_VERSION,
            glas_notice_accepted_at: new Date().toISOString(),
          },
        },
      });
      if (error) throw error;
      changeMode("verify_signup");
      showMessage("Изпратихме шестцифрен код на имейла ви.", "success");
      beginResendCooldown();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Регистрацията е неуспешна.");
    } finally {
      setBusy(false);
    }
  }

  async function verifySignup() {
    if (!supabase) {
      showMessage("Въведете Supabase URL и anon key в mobile/.env.");
      return;
    }
    if (code.length !== 6) {
      showMessage("Въведете шестте цифри от имейла.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: "signup" });
      if (error) throw error;
      onClose();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Кодът не беше приет.");
    } finally {
      setBusy(false);
    }
  }

  async function resendSignupCode() {
    if (!supabase || resendSeconds > 0) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.resend({ email: email.trim(), type: "signup" });
      if (error) throw error;
      showMessage("Изпратихме нов код.", "success");
      beginResendCooldown();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Не успяхме да изпратим нов код.");
    } finally {
      setBusy(false);
    }
  }

  async function sendPasswordResetCode() {
    if (!supabase) {
      showMessage("Въведете Supabase URL и anon key в mobile/.env.");
      return;
    }
    if (!email.trim()) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw error;
      changeMode("verify_reset");
      showMessage("Ако има профил с този имейл, изпратихме код за възстановяване.", "success");
      beginResendCooldown();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Не успяхме да изпратим код.");
    } finally {
      setBusy(false);
    }
  }

  async function resendPasswordResetCode() {
    if (!supabase || resendSeconds > 0) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw error;
      showMessage("Изпратихме нов код.", "success");
      beginResendCooldown();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Не успяхме да изпратим нов код.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyPasswordResetCode() {
    if (!supabase) {
      showMessage("Въведете Supabase URL и anon key в mobile/.env.");
      return;
    }
    if (code.length !== 6) {
      showMessage("Въведете шестте цифри от имейла.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: "recovery" });
      if (error) throw error;
      changeMode("new_password");
      showMessage("Кодът е потвърден. Задайте нова парола.", "success");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Кодът не беше приет.");
    } finally {
      setBusy(false);
    }
  }

  async function saveNewPassword() {
    if (!supabase) {
      showMessage("Въведете Supabase URL и anon key в mobile/.env.");
      return;
    }
    if (newPassword.length < 8) {
      showMessage("Паролата трябва да съдържа поне 8 символа.");
      return;
    }
    if (newPassword !== confirmPassword) {
      showMessage("Паролите не съвпадат.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      showMessage("Паролата е променена.", "success");
      onClose();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Не успяхме да променим паролата.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      onClose();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Изходът е неуспешен.");
    } finally {
      setBusy(false);
    }
  }

  const copy = getScreenCopy(mode, email);
  const metadata = session?.user.user_metadata ?? {};
  const profileName = typeof metadata.full_name === "string" ? metadata.full_name : undefined;
  const profilePhone = typeof metadata.phone === "string" ? metadata.phone : undefined;
  const isEntryMode = mode === "login" || mode === "signup";

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={authStyles.backdrop}
      >
        <Animated.View pointerEvents="none" style={[authStyles.backdropScrim, { opacity: entrance }]} />
        <Animated.View
          accessibilityViewIsModal
          style={[
            authStyles.dialog,
            {
              opacity: entrance,
              transform: [{
                translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
              }],
            },
          ]}
        >
          <ScrollView
            contentContainerStyle={authStyles.dialogContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={authStyles.header}>
              <View style={authStyles.brand}>
                <View style={authStyles.brandMark}>
                  <GlasMascot size={22} />
                </View>
                <View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                    <Text style={authStyles.brandName}>ГЛАС</Text>
                    <FlagRule width={20} />
                  </View>
                  <Text style={authStyles.brandCaption}>Граждански сигнали</Text>
                </View>
              </View>
              <Pressable
                accessibilityLabel="Затвори"
                accessibilityRole="button"
                hitSlop={8}
                onPress={onClose}
                style={authStyles.closeButton}
              >
                <Ionicons accessible={false} name="close" size={20} color={colors.muted} />
              </Pressable>
            </View>

            {session ? (
              <View style={authStyles.profile}>
                <View style={authStyles.profileAvatar}>
                  <Text style={authStyles.profileAvatarText}>
                    {(profileName ?? session.user.email ?? "Г").slice(0, 2).toUpperCase()}
                  </Text>
                </View>
                <Text style={authStyles.profileName}>{profileName ?? "Профил на гражданин"}</Text>
                <Text selectable style={authStyles.profileEmail}>{session.user.email}</Text>
                {profilePhone ? <Text style={authStyles.profilePhone}>{profilePhone}</Text> : null}
                <View style={authStyles.profileDivider} />
                <Text style={authStyles.profileNote}>
                  Сигналите от този профил се показват в „Моите“. Може да поискате достъп, корекция или изтриване
                  на данните чрез контактите в правилата.
                </Text>
                <Pressable accessibilityRole="button" onPress={onOpenLegal} style={authStyles.legalLink}>
                  <Ionicons accessible={false} name="shield-checkmark-outline" size={15} color={colors.accent} />
                  <Text style={authStyles.linkText}>Поверителност, условия и контакти</Text>
                </Pressable>
                {message ? <StatusMessage text={message} kind={messageKind} /> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy, busy }}
                  disabled={busy}
                  onPress={signOut}
                  style={[authStyles.signOutButton, busy && authStyles.disabled]}
                >
                  {busy ? <ActivityIndicator color={colors.red} /> : <Ionicons accessible={false} name="log-out-outline" size={17} color={colors.red} />}
                  <Text style={authStyles.signOutText}>{busy ? "Излизане…" : "Изход от профила"}</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {isEntryMode ? (
                  <View style={authStyles.segment}>
                    <Pressable
                      accessibilityRole="tab"
                      accessibilityState={{ selected: mode === "login" }}
                      onPress={() => changeMode("login")}
                      style={[authStyles.segmentItem, mode === "login" && authStyles.segmentItemActive]}
                    >
                      <Text style={[authStyles.segmentText, mode === "login" && authStyles.segmentTextActive]}>Вход</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="tab"
                      accessibilityState={{ selected: mode === "signup" }}
                      onPress={() => changeMode("signup")}
                      style={[authStyles.segmentItem, mode === "signup" && authStyles.segmentItemActive]}
                    >
                      <Text style={[authStyles.segmentText, mode === "signup" && authStyles.segmentTextActive]}>Регистрация</Text>
                    </Pressable>
                  </View>
                ) : null}

                <View style={authStyles.intro}>
                  <Text style={authStyles.heading}>{copy.title}</Text>
                  <Text style={authStyles.description}>{copy.description}</Text>
                </View>

                <View style={authStyles.form}>
                  {mode === "signup" ? (
                    <>
                      <AuthField
                        autoCapitalize="words"
                        autoComplete="name"
                        icon="person-outline"
                        label="Име и фамилия"
                        onChangeText={setName}
                        placeholder="Вашето име"
                        value={name}
                      />
                      <AuthField
                        autoComplete="tel"
                        icon="call-outline"
                        keyboardType="phone-pad"
                        label="Телефон"
                        onChangeText={setPhone}
                        placeholder="+359 88 123 4567"
                        helper="Български номер. Не се потвърждава със SMS и не се изпраща на институцията."
                        value={phone}
                      />
                    </>
                  ) : null}

                  {(mode === "login" || mode === "signup" || mode === "reset") ? (
                    <AuthField
                      autoCapitalize="none"
                      autoComplete="email"
                      icon="mail-outline"
                      keyboardType="email-address"
                      label="Имейл"
                      onChangeText={setEmail}
                      placeholder="name@example.com"
                      returnKeyType={mode === "reset" ? "done" : "next"}
                      value={email}
                    />
                  ) : null}

                  {(mode === "login" || mode === "signup") ? (
                    <AuthField
                      autoCapitalize="none"
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      icon="lock-closed-outline"
                      label="Парола"
                      onChangeText={setPassword}
                      placeholder="Въведете паролата"
                      returnKeyType="done"
                      secureTextEntry={!passwordVisible}
                      value={password}
                      helper={mode === "signup" ? "Поне 8 символа" : undefined}
                      trailing={
                        <Pressable
                          accessibilityLabel={passwordVisible ? "Скрий паролата" : "Покажи паролата"}
                          accessibilityRole="button"
                          hitSlop={8}
                          onPress={() => setPasswordVisible((shown) => !shown)}
                          style={authStyles.fieldAction}
                        >
                          <Ionicons
                            accessible={false}
                            name={passwordVisible ? "eye-off-outline" : "eye-outline"}
                            size={18}
                            color={colors.faint}
                          />
                        </Pressable>
                      }
                    />
                  ) : null}

                  {mode === "signup" ? (
                    <AuthField
                      autoCapitalize="none"
                      autoComplete="new-password"
                      icon="lock-closed-outline"
                      label="Повторете паролата"
                      onChangeText={setConfirmPassword}
                      placeholder="Въведете я отново"
                      secureTextEntry={!passwordVisible}
                      value={confirmPassword}
                    />
                  ) : null}

                  {(mode === "verify_signup" || mode === "verify_reset") ? (
                    <AuthField
                      autoComplete="one-time-code"
                      icon="keypad-outline"
                      keyboardType="number-pad"
                      label="Шестцифрен код"
                      maxLength={6}
                      onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      returnKeyType="done"
                      value={code}
                    />
                  ) : null}

                  {mode === "new_password" ? (
                    <>
                      <AuthField
                        autoCapitalize="none"
                        autoComplete="new-password"
                        icon="lock-closed-outline"
                        label="Нова парола"
                        onChangeText={setNewPassword}
                        placeholder="Поне 8 символа"
                        secureTextEntry={!passwordVisible}
                        value={newPassword}
                        trailing={
                          <Pressable
                            accessibilityLabel={passwordVisible ? "Скрий паролата" : "Покажи паролата"}
                            accessibilityRole="button"
                            hitSlop={8}
                            onPress={() => setPasswordVisible((shown) => !shown)}
                            style={authStyles.fieldAction}
                          >
                            <Ionicons accessible={false} name={passwordVisible ? "eye-off-outline" : "eye-outline"} size={18} color={colors.faint} />
                          </Pressable>
                        }
                      />
                      <AuthField
                        autoCapitalize="none"
                        autoComplete="new-password"
                        icon="lock-closed-outline"
                        label="Повторете паролата"
                        onChangeText={setConfirmPassword}
                        placeholder="Въведете я отново"
                        secureTextEntry={!passwordVisible}
                        value={confirmPassword}
                      />
                    </>
                  ) : null}

                  {mode === "signup" ? (
                    <View style={authStyles.privacyNote}>
                      <Ionicons accessible={false} name="shield-checkmark-outline" size={17} color={colors.accent} />
                      <Text style={authStyles.privacyText}>
                        Пазим име, имейл, телефон и съдържанието на сигналите. Телефонът не се проверява със SMS.
                        Може да поискате достъп, корекция или изтриване.
                      </Text>
                    </View>
                  ) : null}

                  {mode === "signup" ? (
                    <View style={authStyles.legalGroup}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: acceptedLegal }}
                        onPress={() => setAcceptedLegal((value) => !value)}
                        style={authStyles.legalCheckRow}
                      >
                        <View style={[authStyles.checkbox, acceptedLegal && authStyles.checkboxChecked]}>
                          {acceptedLegal ? <Ionicons name="checkmark" size={14} color={colors.onAccent} /> : null}
                        </View>
                        <Text style={authStyles.legalCopy}>
                          Прочетох и приемам условията и известието за поверителност.
                        </Text>
                      </Pressable>
                      <Pressable onPress={onOpenLegal} style={authStyles.legalLink}>
                        <Text style={authStyles.linkText}>Поверителност, условия и ограничения</Text>
                        <Ionicons name="open-outline" size={13} color={colors.accent} />
                      </Pressable>
                    </View>
                  ) : null}

                  {message ? <StatusMessage text={message} kind={messageKind} /> : null}

                  {mode === "login" ? (
                    <>
                      <PrimaryAction
                        busy={busy}
                        busyTitle="Влизане…"
                        disabled={!email.trim() || !password}
                        onPress={submitLogin}
                        title="Вход"
                      />
                      <Pressable onPress={() => changeMode("reset")} style={authStyles.forgotLink}>
                        <Text style={authStyles.linkText}>Забравена парола</Text>
                      </Pressable>
                    </>
                  ) : null}

                  {mode === "signup" ? (
                    <PrimaryAction
                      busy={busy}
                      busyTitle="Регистрация…"
                      disabled={
                        name.trim().length < 2
                        || !normalizeBulgarianPhone(phone)
                        || !email.trim()
                        || password.length < 8
                        || password !== confirmPassword
                        || !acceptedLegal
                      }
                      onPress={submitSignup}
                      title="Създай профил"
                    />
                  ) : null}

                  {mode === "verify_signup" ? (
                    <>
                      <PrimaryAction
                        busy={busy}
                        busyTitle="Проверка…"
                        disabled={code.length !== 6}
                        onPress={verifySignup}
                        title="Потвърди имейла"
                      />
                      <ResendAction seconds={resendSeconds} onPress={resendSignupCode} />
                    </>
                  ) : null}

                  {mode === "reset" ? (
                    <PrimaryAction
                      busy={busy}
                      busyTitle="Изпращане…"
                      disabled={!email.trim()}
                      onPress={sendPasswordResetCode}
                      title="Изпрати код"
                    />
                  ) : null}

                  {mode === "verify_reset" ? (
                    <>
                      <PrimaryAction
                        busy={busy}
                        busyTitle="Проверка…"
                        disabled={code.length !== 6}
                        onPress={verifyPasswordResetCode}
                        title="Потвърди кода"
                      />
                      <ResendAction seconds={resendSeconds} onPress={resendPasswordResetCode} />
                    </>
                  ) : null}

                  {mode === "new_password" ? (
                    <PrimaryAction
                      busy={busy}
                      busyTitle="Запазване…"
                      disabled={!newPassword || !confirmPassword}
                      onPress={saveNewPassword}
                      title="Запази новата парола"
                    />
                  ) : null}
                </View>

                <View style={authStyles.footer}>
                  {mode === "login" ? (
                    <View style={authStyles.footerPrompt}>
                      <Text style={authStyles.footerText}>Нямате профил?</Text>
                      <Pressable onPress={() => changeMode("signup")}>
                        <Text style={authStyles.linkText}>Създайте го</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {mode === "signup" ? (
                    <View style={authStyles.footerPrompt}>
                      <Text style={authStyles.footerText}>Вече имате профил?</Text>
                      <Pressable onPress={() => changeMode("login")}>
                        <Text style={authStyles.linkText}>Вход</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {mode === "reset" || mode === "verify_reset" || mode === "verify_signup" ? (
                    <Pressable onPress={() => changeMode("login")} style={authStyles.backLink}>
                      <Text style={authStyles.linkText}>Назад към вход</Text>
                    </Pressable>
                  ) : null}
                </View>
              </>
            )}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function StatusMessage({ text, kind }: { text: string; kind: "error" | "success" }) {
  const isError = kind === "error";
  return (
    <View
      accessibilityLiveRegion={isError ? "assertive" : "polite"}
      style={[authStyles.message, isError ? authStyles.errorMessage : authStyles.successMessage]}
    >
      <Ionicons
        accessible={false}
        name={isError ? "alert-circle-outline" : "checkmark-circle-outline"}
        size={16}
        color={isError ? colors.red : colors.green}
      />
      <Text style={[authStyles.messageText, isError ? authStyles.errorText : authStyles.successText]}>{text}</Text>
    </View>
  );
}

function ResendAction({ seconds, onPress }: { seconds: number; onPress: () => void }) {
  const disabled = seconds > 0;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={authStyles.resendButton}>
      <Text style={[authStyles.linkText, disabled && authStyles.linkDisabled]}>
        {disabled ? `Изпрати отново след ${seconds} сек.` : "Изпрати нов код"}
      </Text>
    </Pressable>
  );
}

function normalizeBulgarianPhone(value: string): string | null {
  const compact = value.replace(/[\s().-]/g, "");
  if (/^0\d{9}$/.test(compact)) return `+359${compact.slice(1)}`;
  if (/^\+359\d{9}$/.test(compact)) return compact;
  return null;
}

const authStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  backdropScrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(3, 5, 8, 0.82)",
  },
  dialog: {
    width: "100%",
    maxWidth: 440,
    maxHeight: "92%",
    overflow: "hidden",
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sheet,
    shadowColor: "#000000",
    shadowOpacity: 0.5,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 24 },
    elevation: 12,
  },
  dialogContent: { padding: 24, gap: 20 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  brandName: { color: colors.ink, fontSize: 16, fontWeight: "600", letterSpacing: 0.4 },
  brandCaption: { color: colors.muted, fontSize: 11, marginTop: 1 },
  closeButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segment: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    borderRadius: 13,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentItem: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 9 },
  segmentItemActive: { backgroundColor: colors.accentPale, borderWidth: 1, borderColor: "#4A3A18" },
  segmentText: { color: colors.faint, fontSize: 13, fontWeight: "500" },
  segmentTextActive: { color: colors.accent, fontWeight: "600" },
  intro: { gap: 6 },
  heading: { color: colors.ink, fontSize: 24, lineHeight: 30, fontWeight: "600", letterSpacing: -0.3 },
  description: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  form: { gap: 15 },
  fieldGroup: { gap: 7 },
  fieldLabel: { color: colors.ink, fontSize: 13, lineHeight: 18, fontWeight: "500" },
  inputFrame: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 13,
  },
  inputFocused: { borderColor: colors.accent },
  input: { flex: 1, minHeight: 50, paddingVertical: 12, color: colors.ink, fontSize: 15 },
  codeInput: { textAlign: "center", letterSpacing: 8, fontVariant: ["tabular-nums"] },
  fieldHelper: { color: colors.faint, fontSize: 11, lineHeight: 16 },
  fieldAction: { paddingLeft: 10, paddingVertical: 12 },
  privacyNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    padding: 12,
    borderRadius: 11,
    backgroundColor: colors.accentPale,
    borderWidth: 1,
    borderColor: "#3D3218",
  },
  privacyText: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 17 },
  legalGroup: { gap: 6 },
  legalCheckRow: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 10 },
  checkbox: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.faint,
    borderRadius: 6,
  },
  checkboxChecked: { borderColor: colors.accent, backgroundColor: colors.accent },
  legalCopy: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
  legalLink: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", minHeight: 32 },
  primaryButton: {
    minHeight: 52,
    borderRadius: 13,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: colors.accent,
  },
  primaryButtonPressed: { opacity: 0.9, transform: [{ scale: 0.995 }] },
  primaryButtonDisabled: { backgroundColor: colors.raised },
  primaryButtonText: { color: colors.onAccent, fontSize: 15, fontWeight: "600" },
  primaryButtonTextDisabled: { color: colors.faint },
  forgotLink: { alignSelf: "flex-end", paddingVertical: 4 },
  linkText: { color: colors.accent, fontSize: 13, lineHeight: 19, fontWeight: "600" },
  linkDisabled: { color: colors.faint, fontWeight: "400" },
  footer: { alignItems: "center", gap: 8 },
  footerPrompt: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  footerText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  backLink: { paddingVertical: 4 },
  resendButton: { alignSelf: "center", paddingVertical: 4 },
  message: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, borderWidth: 1, borderRadius: 11 },
  errorMessage: { borderColor: "#4A2326", backgroundColor: colors.redPale },
  successMessage: { borderColor: "#1D4133", backgroundColor: colors.greenPale },
  messageText: { flex: 1, fontSize: 12, lineHeight: 18 },
  errorText: { color: colors.red },
  successText: { color: colors.green },
  profile: { alignItems: "center", gap: 8, paddingTop: 6 },
  profileAvatar: {
    width: 68,
    height: 68,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentPale,
    borderWidth: 1,
    borderColor: "#4A3A18",
    marginBottom: 4,
  },
  profileAvatarText: { color: colors.accent, fontSize: 22, fontWeight: "600" },
  profileName: { color: colors.ink, fontSize: 19, fontWeight: "600" },
  profileEmail: { color: colors.muted, fontSize: 13 },
  profilePhone: { color: colors.faint, fontSize: 12 },
  profileDivider: { width: "100%", height: 1, backgroundColor: colors.border, marginVertical: 8 },
  profileNote: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center" },
  signOutButton: {
    minHeight: 46,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#4A2326",
    backgroundColor: colors.redPale,
    marginTop: 8,
  },
  signOutText: { color: colors.red, fontSize: 13, fontWeight: "600" },
  disabled: { opacity: 0.6 },
});
