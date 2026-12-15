import unittest
from email_dispatcher import _photo_attachment_details


class EmailAttachmentTests(unittest.TestCase):
    def test_attachment_type_matches_uploaded_image_format(self):
        expected = {
            "image/jpeg": ("jpeg", "jpg"),
            "image/png": ("png", "png"),
            "image/webp": ("webp", "webp"),
        }
        for mime_type, details in expected.items():
            with self.subTest(mime_type=mime_type):
                self.assertEqual(_photo_attachment_details(mime_type), details)

    def test_rejects_unsupported_attachment_type(self):
        with self.assertRaisesRegex(ValueError, "Unsupported report photo type"):
            _photo_attachment_details("application/octet-stream")


if __name__ == "__main__":
    unittest.main()
