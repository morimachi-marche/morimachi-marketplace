import { type FormEvent, startTransition } from "react";

// useActionState のフォームの送信を、フォームの onSubmit で行う。
// React は、action で送ったフォームを、終わったあとに初めの状態に戻す。状態(useState)で持つチェック、ラジオボタン、
// 選択肢の印は、画面から外れる。そのまま送り直すと、選んだ値が送られない(誤りのあとに送り直すと、選んだ値が消える)。
// 自分で送れば、フォームは戻されない。押したボタンの値(name と value)は、submitter を渡して入れる。
// フォームの action も残す。画面のスクリプトが動く前に送られたときは、action で送られる。
export function submitWithoutReset(formAction: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(
      event.currentTarget,
      (event.nativeEvent as SubmitEvent).submitter,
    );
    startTransition(() => formAction(formData));
  };
}
