export const PASSWORD_RULES = [
  { required: true, message: "Vui lòng nhập mật khẩu" },
  { min: 6, message: "Mật khẩu phải có ít nhất 6 ký tự" },
];

export const confirmRule = (field: string) => ({
  getFieldValue,
}: {
  getFieldValue: (name: string) => unknown;
}) => ({
  validator: (_: unknown, v: string) =>
    !v || v === getFieldValue(field) ? Promise.resolve() : Promise.reject(new Error("Mật khẩu không khớp")),
});
