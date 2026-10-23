import { Alert as NativeAlert, Platform, type AlertButton, type AlertOptions } from "react-native";

/**
 * `Alert.alert` do React Native não faz nada no navegador (react-native-web
 * deixa o método vazio), o que escondia erros e quebrava confirmações como
 * "Excluir produto". Este módulo mantém a mesma assinatura e, na web, usa
 * `window.alert` / `window.confirm`.
 *
 * Regra na web: com mais de um botão, o primeiro botão que não é "cancel"
 * vira o "OK" do confirm; "Cancelar" executa o botão de estilo "cancel" (ou,
 * se não houver, o último botão).
 */
function webAlert(title: string, message?: string, buttons?: AlertButton[]) {
  const text = message ? `${title}\n\n${message}` : title;
  const list = buttons ?? [];

  if (list.length <= 1) {
    window.alert(text);
    list[0]?.onPress?.();
    return;
  }

  const cancel = list.find((button) => button.style === "cancel");
  const primary = list.find((button) => button !== cancel) ?? list[0];
  const dismiss = cancel ?? list[list.length - 1];
  if (window.confirm(`${text}\n\n(OK: ${primary.text ?? "Confirmar"})`)) {
    primary.onPress?.();
  } else if (dismiss !== primary) {
    dismiss.onPress?.();
  }
}

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      webAlert(title, message, buttons);
      return;
    }
    NativeAlert.alert(title, message, buttons, options);
  },
};
