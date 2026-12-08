import {
  getVerseServerMoods,
  getVerseServerMoodArtists,
} from "../services/verseserver.service.js";

export async function getMoodCatalogue(req, res, next) {
  try {
    const moods = await getVerseServerMoods();

    return res.json({
      success: true,
      moods,
    });
  } catch (error) {
    next(error);
  }
}

export async function getArtistSpotlight(req, res, next) {
  try {
    const mood = req.query.mood;

    if (
      typeof mood !== "string" ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(mood)
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid mood is required.",
      });
    }

    const result = await getVerseServerMoodArtists(mood);

    return res.json({
      success: true,
      mood: result.mood,
      count: result.artists?.length ?? 0,
      artists: result.artists ?? [],
    });
  } catch (error) {
    next(error);
  }
}
