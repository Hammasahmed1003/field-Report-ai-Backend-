const mapUserResponse = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  isVerified: Boolean(user.is_verified),
  isProfileComplete: Boolean(user.is_profile_complete),
  createdAt: user.created_at,
  updatedAt: user.updated_at,
});

module.exports = {
  mapUserResponse,
};
