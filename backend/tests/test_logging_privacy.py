import logging

from app.core.logging import configure_logging


def test_debug_mode_does_not_log_sql_rows(capsys):
    root = logging.getLogger()
    original_handlers, original_level = root.handlers[:], root.level
    logger_names = ('sqlalchemy.engine', 'uvicorn.access', 'httpx', 'httpcore')
    original_levels = {name: logging.getLogger(name).level for name in logger_names}
    try:
        configure_logging(debug=True)
        engine = logging.getLogger('sqlalchemy.engine.Engine')
        engine.debug('Row containing private account fields')
        engine.warning('Database connection unavailable')
        output = capsys.readouterr().out
        assert 'private account fields' not in output
        assert 'Database connection unavailable' in output
    finally:
        root.handlers = original_handlers
        root.setLevel(original_level)
        for name, level in original_levels.items():
            logging.getLogger(name).setLevel(level)
