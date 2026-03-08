const randomPart = (length: number = 16) => {
  return Math.random()
    .toString(36)
    .substring(2, 2 + length);
};

export const generateClientKey = () => {
  const clientKey = `ck_${Date.now()}_${randomPart(8)}`;
  return clientKey;
};

export const generateSecretKey = () => {
  const secretKey = `sk_${Date.now()}_${randomPart(16)}`;
  return secretKey;
};

export const generateProjectId = () => {
  const projectId = `p_id_${Date.now()}_${randomPart(8)}`;
  return projectId;
};
