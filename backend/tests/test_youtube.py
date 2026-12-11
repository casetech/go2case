import pytest

from app.youtube import extract_video_id, thumbnail_for

VID = "dQw4w9WgXcQ"


@pytest.mark.parametrize(
    "url",
    [
        VID,
        f"https://www.youtube.com/watch?v={VID}",
        f"https://youtube.com/watch?v={VID}&t=42s",
        f"https://m.youtube.com/watch?feature=share&v={VID}",
        f"www.youtube.com/watch?v={VID}",
        f"https://youtu.be/{VID}",
        f"https://youtu.be/{VID}?si=abc123",
        f"https://www.youtube.com/shorts/{VID}",
        f"https://www.youtube.com/embed/{VID}",
        f"https://www.youtube.com/live/{VID}?feature=share",
        f"https://www.youtube-nocookie.com/embed/{VID}",
        f"  https://youtu.be/{VID}  ",
    ],
)
def test_extracts_id_from_common_links(url):
    assert extract_video_id(url) == VID


@pytest.mark.parametrize(
    "url",
    [
        "",
        "not a link",
        "https://www.youtube.com/@casetech",
        "https://www.youtube.com/watch?v=short",
        f"https://evil.example.com/watch?v={VID}",
        f"https://youtube.com.evil.example/watch?v={VID}",
        "https://www.youtube.com/playlist?list=PL123",
    ],
)
def test_rejects_non_video_links(url):
    assert extract_video_id(url) is None


def test_thumbnail_url():
    assert thumbnail_for(VID) == f"https://i.ytimg.com/vi/{VID}/hqdefault.jpg"
