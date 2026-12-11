import asyncio
import logging
from uuid import UUID

import asyncpg
from redis.asyncio import Redis

from app.config import get_settings
from app.email_dispatcher import send_confirmation_email, send_report_email
from app.storage_service import load_image

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("glas.worker")


async def main() -> None:
    settings = get_settings()
    db = await asyncpg.create_pool(settings.database_url, min_size=1, max_size=3)
    redis = Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        await redis.ping()
        while await redis.rpoplpush("glas:processing", "glas:dispatch"):
            pass
        logger.info("Email dispatch worker ready.")
        while True:
            report_id_text = await redis.brpoplpush("glas:dispatch", "glas:processing", timeout=0)
            if not report_id_text:
                continue
            report_id = UUID(report_id_text)
            try:
                report = await db.fetchrow("SELECT * FROM reports WHERE id=$1", report_id)
                if report is None:
                    logger.error("Queued report %s does not exist.", report_id)
                    await redis.lrem("glas:processing", 1, report_id_text)
                    continue
                photo, mime_type = await load_image(settings, report["image_path"])
                await send_report_email(settings, dict(report), photo, mime_type)
                final_status = "Test Delivered" if report["is_test"] else "Dispatched"
                await db.execute(
                    "UPDATE reports SET status=$2, updated_at=NOW() WHERE id=$1",
                    report_id,
                    final_status,
                )
                logger.info("Delivered report %s to configured mail recipient.", report_id)
                if not report["is_test"]:
                    try:
                        await send_confirmation_email(settings, dict(report))
                    except Exception:
                        logger.exception("Could not send submitter confirmation for report %s.", report_id)
            except Exception:
                logger.exception("Dispatch failed for report %s.", report_id)
                await db.execute(
                    "UPDATE reports SET status='Failed', updated_at=NOW() WHERE id=$1",
                    report_id,
                )
            finally:
                await redis.lrem("glas:processing", 1, report_id_text)
    finally:
        await redis.aclose()
        await db.close()


if __name__ == "__main__":
    asyncio.run(main())
