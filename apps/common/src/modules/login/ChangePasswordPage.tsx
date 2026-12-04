import { useState } from "react";
import Box from "@mui/material/Box";
import { zodResolver } from "@hookform/resolvers/zod";
import { commonPaths } from "@insurance-poc/routes";
import { CustomButton, CustomSnackbar, CustomTextField } from "@insurance-poc/ui";
import { clearSession, getSessionUser } from "@insurance-poc/utils";
import { Controller, useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { useChangePasswordMutation } from "../../services/authApi";
import { AuthPasswordField } from "./AuthPasswordField";
import { AuthShell } from "./AuthShell";
import {
  apiResultMessage,
  authSnackbar,
  closedAuthSnackbar,
  readApiMessage,
  type AuthSnackbarState,
} from "./authFeedback";
import { changePasswordSchema, type ChangePasswordForm } from "./changePasswordSchema";

const SUCCESS_REDIRECT_MS = 1800;

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const [changePassword] = useChangePasswordMutation();
  const [snackbar, setSnackbar] = useState<AuthSnackbarState>(closedAuthSnackbar);
  const [redirecting, setRedirecting] = useState(false);
  const sessionUsername = getSessionUser()?.username ?? "";

  const { control, handleSubmit, formState } = useForm<ChangePasswordForm>({
    resolver: zodResolver(changePasswordSchema),
    mode: "onChange",
    defaultValues: {
      username: sessionUsername,
      oldPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async (values: ChangePasswordForm) => {
    setSnackbar(closedAuthSnackbar);
    try {
      const result = await changePassword({
        username: values.username,
        oldPassword: values.oldPassword,
        newPassword: values.newPassword,
      }).unwrap();
      const message = apiResultMessage(result.message, "Password changed");
      setSnackbar(authSnackbar(message, "success"));
      setRedirecting(true);
      window.setTimeout(() => {
        clearSession();
        void navigate(commonPaths.login, { replace: true });
      }, SUCCESS_REDIRECT_MS);
    } catch (reason: unknown) {
      const message = readApiMessage(reason, "Unable to change the password.");
      setSnackbar(authSnackbar(message, "error"));
    }
  };

  return (
    <>
      <AuthShell subtitle="Change your password">
        <Box
          component="form"
          onSubmit={handleSubmit(onSubmit)}
          sx={{ display: "flex", flexDirection: "column", gap: 2 }}
        >
          <Controller
            name="username"
            control={control}
            render={({ field }) => (
              <CustomTextField
                fullWidth
                name={field.name}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                labelText="User ID"
                mandatory
                disabled
                slotProps={{
                  input: {
                    readOnly: true,
                    autoComplete: "username",
                  },
                }}
              />
            )}
          />
          <AuthPasswordField
            name="oldPassword"
            control={control}
            label="Current password"
            placeholder="Enter your current password"
            autoComplete="current-password"
          />
          <AuthPasswordField
            name="newPassword"
            control={control}
            label="New password"
            placeholder="Enter your new password"
            autoComplete="new-password"
          />
          <AuthPasswordField
            name="confirmPassword"
            control={control}
            label="Confirm password"
            placeholder="Re-enter your new password"
            autoComplete="new-password"
          />

          <CustomButton
            fullWidth
            variant="contained"
            type="submit"
            disabled={!formState.isValid || formState.isSubmitting || redirecting}
            sx={{ py: 1.25, borderRadius: "50px" }}
          >
            {formState.isSubmitting ? "Saving..." : "Change password"}
          </CustomButton>
        </Box>
      </AuthShell>

      <CustomSnackbar
        open={snackbar.open}
        message={snackbar.message}
        severity={snackbar.severity}
        onClose={() => setSnackbar(closedAuthSnackbar)}
      />
    </>
  );
}
