import {
  createPulseProfile,
  getPulseProfile,
} from "../services/pulse.service.js";

export async function getMyPulseProfile(req, res, next) {
  try {
    const profile = await getPulseProfile(req.user.id);

    return res.status(200).json({
      success: true,
      hasProfile: Boolean(profile),
      profile,
    });
  } catch (error) {
    next(error);
  }
}

export async function createMyPulseProfile(req, res, next) {
  try {
    const profile = await createPulseProfile(
      req.user.id,
      req.body.username
    );

    return res.status(201).json({
      success: true,
      message: "Pulse profile created successfully.",
      profile,
    });
  } catch (error) {
    next(error);
  }
}
