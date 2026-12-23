class Problema(Exception):
    """Error que la pantalla puede enseñar tal cual."""

    def __init__(self, codigo: int, texto: str):
        super().__init__(texto)
        self.codigo, self.texto = codigo, texto
